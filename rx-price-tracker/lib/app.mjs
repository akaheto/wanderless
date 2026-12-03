// The whole app as one request handler, used by both the local server (server.mjs) and
// the Vercel function (api/app.mjs).
//
// Password: when APP_PASSWORD is set, every request — page, script and search — needs it
// (the browser shows its own sign-in box; any user name works). On Vercel it is required:
// if APP_PASSWORD is missing there, the app refuses to serve anything rather than run open.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createHash, timingSafeEqual } from "node:crypto";
import { searchPrices } from "./search.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

const STATIC = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/sites.js": ["sites.js", "text/javascript; charset=utf-8"],
};

function send(res, status, body, type = "application/json; charset=utf-8", extra = {}) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-robots-tag": "noindex", ...extra });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

const digest = (s) => createHash("sha256").update(String(s)).digest();

export function passwordOk(header, password) {
  const m = /^Basic\s+(.+)$/i.exec(header || "");
  if (!m) return false;
  let decoded;
  try {
    decoded = Buffer.from(m[1], "base64").toString("utf8");
  } catch {
    return false;
  }
  const given = decoded.slice(decoded.indexOf(":") + 1);
  return timingSafeEqual(digest(given), digest(password));
}

export function createHandler({ env = process.env, search = searchPrices } = {}) {
  const password = env.APP_PASSWORD || "";
  const mustHavePassword = env.VERCEL === "1" || env.REQUIRE_PASSWORD === "1";

  return async function handle(req, res) {
    if (mustHavePassword && !password) {
      return send(res, 503, "This site is locked: no password is configured yet. Set APP_PASSWORD in the Vercel project's Environment Variables, then redeploy.", "text/plain; charset=utf-8");
    }
    if (password && !passwordOk(req.headers.authorization, password)) {
      return send(res, 401, "Password required.", "text/plain; charset=utf-8", { "www-authenticate": 'Basic realm="Medication price check", charset="UTF-8"' });
    }

    const url = new URL(req.url, "http://localhost");
    try {
      if (url.pathname === "/api/search") {
        const q = (url.searchParams.get("q") || "").trim();
        if (!q) return send(res, 400, { error: "Missing ?q= (a medication name)" });
        if (q.length > 100) return send(res, 400, { error: "That name is too long." });
        return send(res, 200, await search(q));
      }
      const file = STATIC[url.pathname];
      if (file) return send(res, 200, await readFile(join(root, file[0]), "utf8"), file[1]);
      return send(res, 404, { error: "Not found" });
    } catch (err) {
      // RxNorm itself failed: without it there is no drug to price, so say so plainly.
      console.error(`[${new Date().toISOString()}] ${url.pathname}${url.search}:`, err);
      return send(res, 502, { error: err?.message || String(err) });
    }
  };
}
