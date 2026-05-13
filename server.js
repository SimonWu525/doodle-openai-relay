import http from "node:http";

const PORT = Number(process.env.PORT || 10000);
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_UPSTREAM = "https://api.openai.com";

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    if (url.pathname === "/health") {
      return sendJson(res, 200, { ok: true, service: "doodle-openai-relay" });
    }

    if (!url.pathname.startsWith("/v1/")) {
      return sendJson(res, 404, { error: "Not found" });
    }

    if (!OPENAI_API_KEY) {
      return sendJson(res, 500, { error: "OPENAI_API_KEY missing" });
    }

    const upstreamUrl = OPENAI_UPSTREAM + url.pathname + url.search;
    const headers = { ...req.headers };

    delete headers.host;
    delete headers["x-forwarded-for"];
    delete headers["x-real-ip"];
    delete headers["cf-connecting-ip"];
    delete headers["cf-ipcountry"];
    delete headers["cf-ray"];

    headers.authorization = `Bearer ${OPENAI_API_KEY}`;

    const upstreamResponse = await fetch(upstreamUrl, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : req,
      duplex: "half"
    });

    res.writeHead(upstreamResponse.status, Object.fromEntries(upstreamResponse.headers.entries()));

    if (upstreamResponse.body) {
      for await (const chunk of upstreamResponse.body) {
        res.write(chunk);
      }
    }

    res.end();
  } catch (error) {
    sendJson(res, 500, {
      error: "relay_error",
      message: error?.message || "Unknown error"
    });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`doodle-openai-relay listening on ${PORT}`);
});
