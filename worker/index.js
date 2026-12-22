const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    if (request.method !== "GET") {
      return json({ error: "Method not allowed" }, 405);
    }

    if (url.pathname === "/") {
      return new Response("Law API Worker is running", {
        headers: cors
      });
    }

    if (url.pathname !== "/api/law/search") {
      return json({ error: "Not found" }, 404);
    }

    // 인증값 확인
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

    // 공식 API 요청 주소
    const target = new URL(
      "http://www.law.go.kr/DRF/lawSearch.do"
    );

    target.searchParams.set("OC", oc.trim());
    target.searchParams.set("target", "law");
    target.searchParams.set("type", "JSON");
    target.searchParams.set("query", query.trim());
    target.searchParams.set("search", "1");
    target.searchParams.set("display", "20");
    target.searchParams.set("page", "1");
    target.searchParams.set("sort", "efdes");

    try {
      const response = await fetch(target.toString(), {
        method: "GET",
        redirect: "follow",
        headers: {
          "Accept": "application/json"
        }
      });

      const body = await response.text();

      // API 오류 진단
      if (body.includes("필수입력요소 검증에 실패")) {
        return json({
          error: "Law API parameter validation failed",
          diagnostic: {
            endpoint: target.origin + target.pathname,
            OC_exists: true,
            OC_length: oc.trim().length,
            target: target.searchParams.get("target"),
            type: target.searchParams.get("type"),
            query: target.searchParams.get("query"),
            search: target.searchParams.get("search"),
            httpStatus: response.status
          },
          upstreamResponse: body
        }, 502);
      }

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
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}
