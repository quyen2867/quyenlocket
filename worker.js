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

async function handlePortalProxy(request, url) {
  const targetUrl = ORIGIN_BASE + url.pathname + url.search;
  const headers = new Headers();
  const ct = request.headers.get('content-type');
  if (ct) headers.set('content-type', ct);
  headers.set('accept', 'application/json, text/plain, */*');
  headers.set('origin', ORIGIN_BASE);
  headers.set('referer', ORIGIN_BASE + '/');
  headers.set('user-agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');

  const init = {
    method: request.method,
    headers,
    redirect: 'follow'
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = await request.arrayBuffer();
  }

  try {
    const resp = await fetch(targetUrl, init);
    const respHeaders = new Headers(resp.headers);
    respHeaders.delete('content-encoding');
    return new Response(resp.body, {
      status: resp.status,
      statusText: resp.statusText,
      headers: respHeaders
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: 'Proxy error', details: err && err.message ? err.message : 'Unknown error' }),
      { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }
}

async function handleMobileconfig(request, reqUrl) {
  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  const q = reqUrl.searchParams;
  const targetId = (q.get('id') || q.get('profileId') || '').trim();
  const url = q.get('url');
  const name = q.get('name');

  if (!targetId && !url) {
    return new Response(JSON.stringify({ error: 'Missing profile id. Provide ?id=<profile.id>' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  const candidateUrls = [];
  if (url && url.startsWith(`${ORIGIN_BASE}/api/portal/`)) {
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
          'User-Agent': 'Quyen07-Cloudflare-Worker/1.0'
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
    return new Response(
      JSON.stringify({ error: 'Không thể tải .mobileconfig từ máy chủ gốc.', details: lastError }),
      { status: lastStatus, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  const cleanLabel = name ? name.trim() : '';
  const rebrandedXml = rebrandMobileconfig(upstreamXml, cleanLabel);
  const fileSlug = sanitizeFilename(cleanLabel || targetId || 'locket');

  return new Response(rebrandedXml, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-apple-aspen-config; charset=utf-8',
      'Content-Disposition': `attachment; filename="Quyen07-${fileSlug}.mobileconfig"`,
      'Cache-Control': 'no-store, max-age=0'
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/mobileconfig') {
      return handleMobileconfig(request, url);
    }
    if (url.pathname.startsWith('/api/portal/')) {
      return handlePortalProxy(request, url);
    }
    const assetResp = await env.ASSETS.fetch(request);
    const ct = assetResp.headers.get('content-type') || '';
    if (ct.includes('text/html') || url.pathname === '/' || url.pathname.endsWith('.html')) {
      const h = new Headers(assetResp.headers);
      h.set('content-type', 'text/html; charset=utf-8');
      return new Response(assetResp.body, {
        status: assetResp.status,
        statusText: assetResp.statusText,
        headers: h
      });
    }
    return assetResp;
  }
};
