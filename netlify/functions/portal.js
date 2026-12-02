const ORIGIN_BASE = 'https://nguyenngocanhtu.duckdns.org';

exports.handler = async function (event) {
  const q = { ...(event.queryStringParameters || {}) };
  let subPath = q.path || '';
  delete q.path;

  if (!subPath) {
    subPath = (event.path || '')
      .replace(/^\/\.netlify\/functions\/portal/, '')
      .replace(/^\/api\/portal/, '');
  }
  if (!subPath.startsWith('/')) subPath = '/' + subPath;

  const extraParams = new URLSearchParams(q).toString();
  const qs = extraParams ? `?${extraParams}` : '';
  const targetUrl = `${ORIGIN_BASE}/api/portal${subPath}${qs}`;

  const headers = {
    Accept: 'application/json, text/plain, */*',
    Origin: ORIGIN_BASE,
    Referer: `${ORIGIN_BASE}/`,
    'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  };

  const reqCt = event.headers && (event.headers['content-type'] || event.headers['Content-Type']);
  if (reqCt) headers['Content-Type'] = reqCt;

  const method = event.httpMethod || 'GET';
  const init = { method, headers };

  if (method !== 'GET' && method !== 'HEAD' && event.body) {
    init.body = event.isBase64Encoded ? Buffer.from(event.body, 'base64') : event.body;
  }

  try {
    const resp = await fetch(targetUrl, init);
    const bodyText = await resp.text();
    return {
      statusCode: resp.status,
      headers: {
        'Content-Type': resp.headers.get('content-type') || 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
      },
      body: bodyText
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ error: 'Proxy error', details: err && err.message ? err.message : 'Network error' })
    };
  }
};
