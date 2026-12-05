// The whole app as one request handler, used by both the local server (server.mjs) and
// the Vercel function (api/app.mjs).
//
// Password: when APP_PASSWORD is set, a visitor sees a one-field sign-in page; the right
// password sets a signed cookie good for 30 days on that browser. Changing APP_PASSWORD
// signs everyone out (the cookie is signed with a key derived from it). On Vercel the
// password is required: if APP_PASSWORD is missing there, nothing is served.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { searchPrices } from "./search.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const COOKIE = "rxp_session";
const SESSION_DAYS = 30;
// Slows guessing: after this many wrong passwords from one address, refuse for a while.
const MAX_FAILURES = 10;
const LOCKOUT_MS = 15 * 60 * 1000;

const STATIC = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/sites.js": ["sites.js", "text/javascript; charset=utf-8"],
};

function send(res, status, body, type = "application/json; charset=utf-8", extra = {}) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-robots-tag": "noindex", "x-frame-options": "DENY", ...extra });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

const digest = (s) => createHash("sha256").update(String(s)).digest();
const same = (a, b) => timingSafeEqual(digest(a), digest(b));
const b64url = (buf) => Buffer.from(buf).toString("base64url");

export function makeSession(password, now = Date.now()) {
  const exp = Math.floor(now / 1000) + SESSION_DAYS * 86400;
  const body = `v1.${exp}`;
  return `${body}.${b64url(createHmac("sha256", digest(`rx-session\0${password}`)).update(body).digest())}`;
}

export function sessionOk(token, password, now = Date.now()) {
  const m = /^v1\.(\d{1,12})\.([A-Za-z0-9_-]{43})$/.exec(token || "");
  if (!m || Number(m[1]) * 1000 < now) return false;
  const expected = b64url(createHmac("sha256", digest(`rx-session\0${password}`)).update(`v1.${m[1]}`).digest());
  return same(m[2], expected);
}

function cookieOf(req, name) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

async function readForm(req, limit = 4096) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) throw Object.assign(new Error("Form too large"), { status: 413 });
  }
  return new URLSearchParams(body);
}

const safeNext = (n) => (/^\/[A-Za-z0-9/._-]{0,100}$/.test(n || "") && !String(n).startsWith("//") ? n : "/");
// Only the share-link fragment is carried through sign-in; anything else is dropped.
const safeHash = (h) => (/^#import=[A-Za-z0-9_-]{1,12000}$/.test(h || "") ? h : "");

export function createHandler({ env = process.env, search = searchPrices, now = () => Date.now() } = {}) {
  const password = env.APP_PASSWORD || "";
  const mustHavePassword = env.VERCEL === "1" || env.REQUIRE_PASSWORD === "1";
  const failures = new Map(); // ip -> { count, until }

  async function loginPage(res, status, message = "", hash = "") {
    const html = (await readFile(join(root, "login.html"), "utf8"))
      .replace("<!--MESSAGE-->", message ? `<p class="err" role="alert">${message}</p>` : "")
      .replace('id="hash" value=""', `id="hash" value="${safeHash(hash)}"`);
    return send(res, status, html, "text/html; charset=utf-8");
  }

  return async function handle(req, res) {
    if (mustHavePassword && !password) {
      return send(res, 503, "This site is locked: no password is configured yet. Set APP_PASSWORD in the Vercel project's Environment Variables, then redeploy.", "text/plain; charset=utf-8");
    }
    const url = new URL(req.url, "http://localhost");
    const https = env.VERCEL === "1" || req.headers["x-forwarded-proto"] === "https";
    const cookieFlags = `Path=/; HttpOnly; SameSite=Lax${https ? "; Secure" : ""}`;

    try {
      if (url.pathname === "/logout" && req.method === "POST") {
        return send(res, 303, "", "text/plain", { location: "/", "set-cookie": `${COOKIE}=; Max-Age=0; ${cookieFlags}` });
      }
      if (password) {
        if (url.pathname === "/login" && req.method === "POST") {
          const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
          const f = failures.get(ip);
          const form = await readForm(req);
          if (f && f.count >= MAX_FAILURES && f.until > now()) {
            return loginPage(res, 429, "Too many wrong tries. Wait 15 minutes, then try again.", form.get("hash"));
          }
          if (!same(form.get("password") || "", password)) {
            const next = f && f.until > now() ? f.count + 1 : 1;
            failures.set(ip, { count: next, until: now() + LOCKOUT_MS });
            await new Promise((r) => setTimeout(r, 600));
            return loginPage(res, 401, "That password didn't work. Check capital letters and try again.", form.get("hash"));
          }
          failures.delete(ip);
          return send(res, 303, "", "text/plain", {
            location: safeNext(form.get("next")) + safeHash(form.get("hash")),
            "set-cookie": `${COOKIE}=${makeSession(password, now())}; Max-Age=${SESSION_DAYS * 86400}; ${cookieFlags}`,
          });
        }
        if (!sessionOk(cookieOf(req, COOKIE), password, now())) {
          if (url.pathname.startsWith("/api/")) return send(res, 401, { error: "Signed out. Reload the page to sign in again." });
          return loginPage(res, 401);
        }
      }

      if (url.pathname === "/api/search") {
        const q = (url.searchParams.get("q") || "").trim();
        if (!q) return send(res, 400, { error: "Missing ?q= (a medication name)" });
        if (q.length > 100) return send(res, 400, { error: "That name is too long." });
        return send(res, 200, await search(q));
      }
      if (url.pathname === "/login") return send(res, 303, "", "text/plain", { location: "/" });
      const file = STATIC[url.pathname];
      if (file) return send(res, 200, await readFile(join(root, file[0]), "utf8"), file[1]);
      return send(res, 404, { error: "Not found" });
    } catch (err) {
      if (err?.status === 413) return send(res, 413, { error: err.message });
      // RxNorm itself failed: without it there is no drug to price, so say so plainly.
      console.error(`[${new Date().toISOString()}] ${url.pathname}:`, err);
      return send(res, 502, { error: err?.message || String(err) });
    }
  };
}
