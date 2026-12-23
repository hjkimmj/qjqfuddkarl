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
      return new Response("Law API Worker is running", { headers: cors });
    }

    const isSearch = url.pathname === "/api/law/search";
    const isDetail = url.pathname === "/api/law/detail";
    if (!isSearch && !isDetail) return json({ error: "Not found" }, 404);

    const oc = env.LAW_OC;
    if (!oc || !oc.trim()) return json({ error: "LAW_OC secret is missing" }, 500);

    const query = (url.searchParams.get("query") || "").trim();
    const id = (url.searchParams.get("id") || "").trim();

    if (isSearch && !query) return json({ error: "query is required" }, 400);
    if (isDetail && !/^\d+$/.test(id)) return json({ error: "id is required" }, 400);

    const target = new URL(
      `https://www.law.go.kr/DRF/${isSearch ? "lawSearch" : "lawService"}.do`
    );
    target.searchParams.set("OC", oc.trim());
    target.searchParams.set("target", "law");
    target.searchParams.set("type", "JSON");

    if (isSearch) {
      target.searchParams.set("query", query);
      target.searchParams.set("search", "1");
      target.searchParams.set("display", "100");
      target.searchParams.set("page", "1");
    } else {
      target.searchParams.set("MST", id);
    }

    // Prefer an explicitly registered API domain; otherwise forward the actual
    // browser page Referer. Never substitute the Worker URL unless neither exists.
    const referer =
      (env.LAW_REFERER || "").trim() ||
      request.headers.get("Referer") ||
      "https://hjkimmj.github.io/qjqfuddkarl/";

    try {
      const upstream = await fetch(target.toString(), {
        method: "GET",
        redirect: "follow",
        headers: {
          "Accept": "application/json",
          "Referer": referer,
          "User-Agent": "Mozilla/5.0 (compatible; LawStudy/1.0)"
        }
      });

      const body = await upstream.text();
      const diagnostic = body.slice(0, 1000);
      if (/검증에 실패|필수입력요소/.test(diagnostic)) {
        return json({
          error: "Law API rejected the request",
          upstreamStatus: upstream.status,
          upstream: diagnostic,
          sentReferer: referer,
          requestType: isSearch ? "search" : "detail"
        }, 502, oc.trim());
      }

      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch {
        return json({
          error: "Law API returned a non-JSON response",
          upstreamStatus: upstream.status,
          contentType: upstream.headers.get("content-type"),
          preview: diagnostic
        }, 502, oc.trim());
      }

      // Never expose the Law.go.kr OC credential in browser-visible response data.
      const safePayload = redactSecret(parsed, oc.trim());
      return new Response(JSON.stringify(safePayload), {
        status: upstream.status,
        headers: {
          ...cors,
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store"
        }
      });
    } catch (error) {
      return json({ error: "Law API request failed", message: error.message }, 502, oc.trim());
    }
  }
};

function redactSecret(value, secret) {
  if (!secret) return value;
  if (typeof value === "string") return value.split(secret).join("***");
  if (Array.isArray(value)) return value.map(item => redactSecret(item, secret));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [
      key.split(secret).join("***"),
      redactSecret(item, secret)
    ]));
  }
  return value;
}

function json(data, status = 200, secret = "") {
  return new Response(JSON.stringify(redactSecret(data, secret), null, 2), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" }
  });
}
