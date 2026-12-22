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

    if (url.pathname === "/") {
      return new Response("Law API Worker is running");
    }

    if (url.pathname !== "/api/law/search") {
      return json({ error: "Not found" }, 404);
    }

    if (!env.LAW_OC) {
      return json({ error: "LAW_OC secret is missing" }, 500);
    }

    const query = url.searchParams.get("query");

    if (!query) {
      return json({ error: "query is required" }, 400);
    }

    const target = new URL(
      "https://www.law.go.kr/DRF/lawSearch.do"
    );

    target.searchParams.set("OC", env.LAW_OC.trim());
    target.searchParams.set("target", "law");
    target.searchParams.set("type", "JSON");
    target.searchParams.set("query", query);
    target.searchParams.set("search", "1");
    target.searchParams.set("display", "20");
    target.searchParams.set("sort", "efdes");

    try {
      const response = await fetch(target.toString());
      const body = await response.text();

      return new Response(body, {
        status: response.status,
        headers: {
          ...cors,
          "Content-Type":
            response.headers.get("content-type") ||
            "application/json; charset=utf-8"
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
```
