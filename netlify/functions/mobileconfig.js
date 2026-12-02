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

function commonHeaders() {
  return {
    Accept: 'application/x-apple-aspen-config, application/xml, text/xml, application/json, */*',
    Origin: ORIGIN_BASE,
    Referer: `${ORIGIN_BASE}/`,
    'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  };
}

function tryExtractPlist(text, ct) {
  if (!text) return null;
  if (text.includes('<plist') || text.includes('PayloadContent')) return text;
  if (ct.includes('json')) {
    try {
      const j = JSON.parse(text);
      const candidates = [
        j.mobileconfig, j.xml, j.plist, j.content, j.data, j.file,
        j.profile?.mobileconfig, j.profile?.xml, j.profile?.plist
      ].filter(v => typeof v === 'string');
      for (const c of candidates) {
        if (c.includes('<plist') || c.includes('PayloadContent')) return c;
        try {
          const decoded = Buffer.from(c, 'base64').toString('utf8');
          if (decoded.includes('<plist') || decoded.includes('PayloadContent')) return decoded;
        } catch (_) {}
      }
    } catch (_) {}
  }
  return null;
}

async function getDownloadSnippets() {
  try {
    const res = await fetch(`${ORIGIN_BASE}/portal.js`, { headers: commonHeaders() });
    if (!res.ok) return [];
    const js = await res.text();
    const matches = [];
    let idx = 0;
    while ((idx = js.indexOf('/api/portal/download', idx)) !== -1) {
      matches.push(js.slice(Math.max(0, idx - 20), idx + 130));
      idx += 20;
    }
    return matches;
  } catch (_) {
    return [];
  }
}

exports.handler = async function (event) {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const q = event.queryStringParameters || {};
  const targetId = (q.id || q.profileId || '').toString().trim();
  const targetCode = (q.code || '').toString().trim();
  const rawUrl = q.url ? q.url.toString().trim() : '';
  const name = q.name;

  if (!targetId && !targetCode && !rawUrl) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ error: 'Missing profile id. Provide ?id=<profile.id>' })
    };
  }

  const candidateUrls = [];
  if (rawUrl) {
    if (rawUrl.startsWith('/')) candidateUrls.push(`${ORIGIN_BASE}${rawUrl}`);
    else if (rawUrl.startsWith(ORIGIN_BASE)) candidateUrls.push(rawUrl);
  }
  for (const val of [targetId, targetCode].filter(Boolean)) {
    const enc = encodeURIComponent(val);
    candidateUrls.push(
      `${ORIGIN_BASE}/api/portal/download/${enc}.mobileconfig`,
      `${ORIGIN_BASE}/api/portal/download/${enc}`,
      `${ORIGIN_BASE}/api/portal/download/${enc}/mobileconfig`,
      `${ORIGIN_BASE}/api/portal/download/${enc}?device=iphone`,
      `${ORIGIN_BASE}/api/portal/download/${enc}.mobileconfig?device=iphone`
    );
  }

  let upstreamXml = null;
  const tried = [];

  for (const upstreamUrl of [...new Set(candidateUrls)]) {
    try {
      const response = await fetch(upstreamUrl, {
        method: 'GET',
        headers: commonHeaders()
      });
      const ct = (response.headers.get('content-type') || '').toLowerCase();
      const text = await response.text();
      const extracted = response.ok ? tryExtractPlist(text, ct) : null;
      if (extracted) {
        upstreamXml = extracted;
        break;
      }
      tried.push(`${response.status} ${ct.split(';')[0]} -> ${upstreamUrl.replace(ORIGIN_BASE, '')}`);
    } catch (err) {
      tried.push(`ERR -> ${upstreamUrl.replace(ORIGIN_BASE, '')}`);
    }
  }

  if (!upstreamXml) {
    const snippets = await getDownloadSnippets();
    return {
      statusCode: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        version: 'v5',
        error: 'Không thể tải .mobileconfig từ máy chủ gốc.',
        tried,
        snippets
      })
    };
  }

  const cleanLabel = name ? name.toString().trim() : '';
  const rebrandedXml = rebrandMobileconfig(upstreamXml, cleanLabel);
  const fileSlug = sanitizeFilename(cleanLabel || targetCode || targetId || 'locket');

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/x-apple-aspen-config; charset=utf-8',
      'Content-Disposition': `attachment; filename="Quyen07-${fileSlug}.mobileconfig"`,
      'Cache-Control': 'no-store, max-age=0'
    },
    body: rebrandedXml
  };
};
