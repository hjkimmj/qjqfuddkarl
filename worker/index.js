const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // CORS 사전 요청
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    if (request.method !== "GET") {
      return json({ error: "Method not allowed" }, 405);
    }

    // Worker 상태 확인
    if (url.pathname === "/") {
      return new Response("Law API Worker is running", {
        headers: cors
      });
    }

    // 검색 주소 확인
    if (url.pathname !== "/api/law/search") {
      return json({ error: "Not found" }, 404);
    }

    // API 인증값 확인
    const oc = env.LAW_OC;

    if (!oc || !oc.trim()) {
      return json({
        error: "LAW_OC secret is missing"
      }, 500);
    }

    // 검색어 확인
    const query = url.searchParams.get("query");

    if (!query || !query.trim()) {
      return json({
        error: "query is required"
      }, 400);
    }

    // 국가법령정보센터 API 요청
    const target = new URL(
      "https://www.law.go.kr/DRF/lawSearch.do"
    );

    target.searchParams.set("OC", oc.trim());
    target.searchParams.set("target", "law");
    target.searchParams.set("type", "JSON");
    target.searchParams.set("query", query.trim());

    try {
      const response = await fetch(target.toString(), {
        method: "GET",
        headers: {
          "Accept": "application/json"
        }
      });

      const body = await response.text();

      return new Response(body, {
        status: response.status,
        headers: {
          ...cors,
          "Content-Type":
            response.headers.get("content-type") ||
            "application/json; charset=utf-8",
          "Cache-Control": "no-store"
        }
      });

    } catch (error) {
      return json({
        error: "Law API request failed",
        message: error.message
      }, 502);
    }
  }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}
