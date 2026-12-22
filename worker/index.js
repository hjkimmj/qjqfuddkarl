export default {
  async fetch(request) {
    return new Response("Worker deployment test OK", {
      headers: {
        "Content-Type": "text/plain; charset=utf-8"
      }
    });
  }
};
