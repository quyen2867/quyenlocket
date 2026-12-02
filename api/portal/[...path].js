const ORIGIN_BASE = 'https://nguyenngocanhtu.duckdns.org';

module.exports = async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const targetUrl = `${ORIGIN_BASE}${url.pathname}${url.search}`;

  const headers = {
    Accept: 'application/json, text/plain, */*',
    Origin: ORIGIN_BASE,
    Referer: `${ORIGIN_BASE}/`,
    'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  };

  if (req.headers['content-type']) {
    headers['Content-Type'] = req.headers['content-type'];
  }

  const init = {
    method: req.method || 'GET',
    headers
  };

  if (init.method !== 'GET' && init.method !== 'HEAD' && req.body !== undefined) {
    init.body = typeof req.body === 'string' || Buffer.isBuffer(req.body)
      ? req.body
      : JSON.stringify(req.body);
  }

  try {
    const resp = await fetch(targetUrl, init);
    const bodyText = await resp.text();
    const ct = resp.headers.get('content-type') || 'application/json; charset=utf-8';
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(resp.status).send(bodyText);
  } catch (err) {
    return res.status(502).json({
      error: 'Proxy error',
      details: err && err.message ? err.message : 'Network error'
    });
  }
};
