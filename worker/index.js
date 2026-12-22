```js
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // CORS 사전 요청
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cors });
    }

    // GET 요청만 허용
    if (request.method !== 'GET') {
      return json({ error: 'Method not allowed' }, 405);
    }

    // API 경로 확인
    if (!url.pathname.startsWith('/api/law/')) {
      return json({ error: 'Not found' }, 404);
    }

    // 인증키 확인
    if (!env.LAW_OC || !env.LAW_OC.trim()) {
      return json({ error: 'LAW_OC secret is missing' }, 500);
    }

    let targetUrl;

    // 1. 법령 검색
    if (url.pathname === '/api/law/search') {
      const query = url.searchParams.get('query');

      if (!query) {
        return json({ error: 'query is required' }, 400);
      }

      targetUrl = new URL(
        'https://www.law.go.kr/DRF/lawSearch.do'
      );

      targetUrl.searchParams.set('OC', env.LAW_OC.trim());
      targetUrl.searchParams.set('target', 'law');
      targetUrl.searchParams.set('type', 'JSON');
      targetUrl.searchParams.set('query', query);
      targetUrl.searchParams.set('search', '1');
      targetUrl.searchParams.set('display', '20');
      targetUrl.searchParams.set('sort', 'efdes');

    // 2. 법령 상세 조회
    } else if (url.pathname === '/api/law/detail') {
      const id = url.searchParams.get('id');

      if (!id) {
        return json({ error: 'id is required' }, 400);
      }

      targetUrl = new URL(
        'https://www.law.go.kr/DRF/lawService.do'
      );

      targetUrl.searchParams.set('OC', env.LAW_OC.trim());
      targetUrl.searchParams.set('target', 'law');
      targetUrl.searchParams.set('type', 'JSON');
      targetUrl.searchParams.set('ID', id);

    } else {
      return json({ error: 'Not found' }, 404);
    }

    // 국가법령정보 API 요청
    try {
      const upstream = await fetch(targetUrl.toString(), {
        headers: {
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(15000)
      });

      const body = await upstream.text();

      return new Response(body, {
        status: upstream.status,
        headers: {
          ...cors,
          'Content-Type':
            upstream.headers.get('content-type') ||
            'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300'
        }
      });

    } catch (error) {
      return json({
        error: 'Law API request failed',
        message: error.message
      }, 502);
    }
  }
};

// JSON 응답 함수
function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      ...cors,
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}
```
