const ORIGIN_BASE = 'https://nguyenngocanhtu.duckdns.org';

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeFilename(str) {
  return String(str || 'profile')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 60);
}

/**
 * Rewrite PayloadDisplayName and PayloadOrganization to Quyen07
 * while strictly preserving ServerURL, Root CA certificates (<data>), UUIDs, and DNS settings.
 */
function rebrandMobileconfig(xmlText, customName) {
  const displayValue = escapeXml(customName ? `Quyen07 · ${customName}` : 'Quyen07');
  const orgValue = 'Quyen07';

  let updated = xmlText.replace(
    /(<key>\s*PayloadDisplayName\s*<\/key>\s*<string>)([\s\S]*?)(<\/string>)/g,
    (_, open, _oldVal, close) => `${open}${displayValue}${close}`
  );

  updated = updated.replace(
    /(<key>\s*PayloadOrganization\s*<\/key>\s*<string>)([\s\S]*?)(<\/string>)/g,
    (_, open, _oldVal, close) => `${open}${orgValue}${close}`
  );

  return updated;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { id, profileId, name, url } = req.query || {};
  const targetId = (id || profileId || '').toString().trim();

  if (!targetId && !url) {
    return res.status(400).json({
      error: 'Missing profile id. Provide ?id=<profile.id>'
    });
  }

  const candidateUrls = [];

  if (url && typeof url === 'string' && url.startsWith(`${ORIGIN_BASE}/api/portal/`)) {
    candidateUrls.push(url);
  }

  if (targetId) {
    const encodedId = encodeURIComponent(targetId);
    candidateUrls.push(
      `${ORIGIN_BASE}/api/portal/profiles/${encodedId}/mobileconfig`,
      `${ORIGIN_BASE}/api/portal/profiles/${encodedId}/download`,
      `${ORIGIN_BASE}/api/portal/mobileconfig/${encodedId}`
    );
  }

  let upstreamXml = null;
  let lastStatus = 502;
  let lastError = 'Upstream fetch failed';

  for (const upstreamUrl of candidateUrls) {
    try {
      const response = await fetch(upstreamUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/x-apple-aspen-config, application/xml, text/xml, */*',
          'User-Agent': 'Quyen07-Vercel-Proxy/1.0'
        }
      });

      if (!response.ok) {
        lastStatus = response.status;
        lastError = `Upstream returned HTTP ${response.status}`;
        continue;
      }

      const text = await response.text();
      if (text && (text.includes('<plist') || text.includes('PayloadContent'))) {
        upstreamXml = text;
        break;
      }

      lastStatus = 502;
      lastError = 'Upstream response is not a valid .mobileconfig plist';
    } catch (err) {
      lastStatus = 502;
      lastError = err && err.message ? err.message : 'Network error';
    }
  }

  if (!upstreamXml) {
    return res.status(lastStatus).json({
      error: 'Không thể tải cấu hình .mobileconfig từ máy chủ gốc.',
      details: lastError
    });
  }

  const cleanLabel = name ? name.toString().trim() : '';
  const rebrandedXml = rebrandMobileconfig(upstreamXml, cleanLabel);
  const fileSlug = sanitizeFilename(cleanLabel || targetId || 'locket');

  res.setHeader('Content-Type', 'application/x-apple-aspen-config; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="Quyen07-${fileSlug}.mobileconfig"`);
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  return res.status(200).send(rebrandedXml);
};
