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

    const oc = env.LAW_OC;

    if (!oc || !oc.trim()) {
      return json({
        error: "LAW_OC secret is missing"
      }, 500);
    }

    // 공식 예시와 동일한 필수 파라미터만 먼저 전송
    const target = new URL(
      "https://www.law.go.kr/DRF/lawSearch.do"
    );

    target.searchParams.set("OC", oc.trim());
    target.searchParams.set("target", "law");
    target.searchParams.set("type", "JSON");

    // 검색어가 전달된 경우에만 추가
    const query = url.searchParams.get("query");

    if (query && query.trim()) {
      target.searchParams.set("query", query.trim());
    }

    // 법제처는 신청 시 등록한 도메인을 Referer로 확인할 수 있음
    // LAW_REFERER가 없으면 이 Worker의 주소를 사용
    const referer = (env.LAW_REFERER || "").trim() || `${url.origin}/`;

    try {
      const response = await fetch(target.toString(), {
        method: "GET",
        redirect: "follow",
        headers: {
          "Accept": "application/json",
          "Referer": referer,
          "User-Agent": "Mozilla/5.0 (compatible; LawStudy/1.0)"
        }
      });

      const body = await response.text();

      // 인증 실패도 HTTP 200으로 오므로 본문을 확인
      if (body.includes("검증에 실패")) {
        return json({
          error: "Law API rejected the request",
          upstream: body.slice(0, 500),
          sentReferer: referer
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
