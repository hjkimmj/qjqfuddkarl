const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (!url.pathname.startsWith('/api/law/')) return json({ error: 'Not found' }, 404);
    if (!env.LAW_OC) return json({ error: 'LAW_OC secret is missing' }, 500);
    let targetUrl;
    if (url.pathname === '/api/law/search') {
      const query = url.searchParams.get('query');
      if (!query) return json({ error: 'query is required' }, 400);
      targetUrl = new URL('https://www.law.go.kr/DRF/lawSearch.do');
      targetUrl.search = new URLSearchParams({ OC: env.LAW_OC, target: 'law', type: 'JSON', query, search: '1', display: '20', sort: 'efdes' });
    } else if (url.pathname === '/api/law/detail') {
      const id = url.searchParams.get('id');
      if (!id) return json({ error: 'id is required' }, 400);
      targetUrl = new URL('http://www.law.go.kr/DRF/lawSearch.do');
      targetUrl.search = new URLSearchParams({
  OC: env.LAW_OC.trim(),
  target: 'law',
  type: 'JSON',
  query: query,
  search: '1',
  display: '20',
  sort: 'efdes'
}).toString();
    } else return json({ error: 'Not found' }, 404);
    try {
      const upstream = await fetch(targetUrl.toString(), {
  headers: { 'Accept': 'application/json' },
  signal: AbortSignal.timeout(15000)
});
      const body = await upstream.text();
      return new Response(body, {
        status: upstream.status,
        headers: { ...cors, 'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
      });
    } catch (error) { return json({ error: error.message }, 502); }
  }
};
function json(value, status=200) {
  return new Response(JSON.stringify(value), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });
}
