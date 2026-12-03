#!/usr/bin/env node
// Local server: serves the page and answers /api/search. No dependencies — Node 18.17+.
//   node server.mjs            then open http://localhost:5178
//   PORT=8080 node server.mjs  to use another port

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { searchPrices } from "./lib/search.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "public");
const PORT = Number(process.env.PORT) || 5178;
const HOST = process.env.HOST || "127.0.0.1";

const STATIC = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/sites.js": ["sites.js", "text/javascript; charset=utf-8"],
};

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname === "/api/search") {
      const q = (url.searchParams.get("q") || "").trim();
      if (!q) return send(res, 400, { error: "Missing ?q= (a medication name)" });
      if (q.length > 100) return send(res, 400, { error: "That name is too long." });
      const result = await searchPrices(q);
      return send(res, 200, result);
    }
    const file = STATIC[url.pathname];
    if (file) return send(res, 200, await readFile(join(root, file[0]), "utf8"), file[1]);
    return send(res, 404, { error: "Not found" });
  } catch (err) {
    // RxNorm itself failed: without it there is no drug to price, so say so plainly.
    console.error(`[${new Date().toISOString()}] ${req.url}:`, err);
    return send(res, 502, { error: err?.message || String(err) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Rx price tracker running: http://localhost:${PORT}`);
});
