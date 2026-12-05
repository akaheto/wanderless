import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { createHandler, makeSession, sessionOk } from "../lib/app.mjs";

function call(handler, url, { method = "GET", headers = {}, body = "" } = {}) {
  return new Promise((resolve) => {
    const req = Object.assign(Readable.from(body ? [body] : []), { url, method, headers, socket: { remoteAddress: "1.2.3.4" } });
    const res = {
      writeHead(status, h) {
        this.status = status;
        this.headers = h;
      },
      end(b) {
        resolve({ status: this.status, headers: this.headers, body: String(b) });
      },
    };
    handler(req, res);
  });
}
const PW = "blue-heron-42";
const fakeSearch = async (q) => ({ drug: { found: true, generic: q }, offers: [], sources: [] });
const vercel = (extra = {}) => createHandler({ env: { VERCEL: "1", APP_PASSWORD: PW }, search: fakeSearch, ...extra });
const login = (h, password, extra = "") => call(h, "/login", { method: "POST", body: `password=${encodeURIComponent(password)}${extra}` });
const cookieFrom = (r) => r.headers["set-cookie"].split(";")[0];

test("on Vercel with no password set, nothing is served", async () => {
  const h = createHandler({ env: { VERCEL: "1" }, search: fakeSearch });
  for (const path of ["/", "/sites.js", "/api/search?q=lipitor", "/login"]) {
    const r = await call(h, path);
    assert.equal(r.status, 503, path);
  }
});

test("signed out: pages show the sign-in form, the API answers 401, files stay hidden", async () => {
  const h = vercel();
  for (const path of ["/", "/index.html", "/sites.js", "/nope"]) {
    const r = await call(h, path);
    assert.equal(r.status, 401, path);
    assert.match(r.body, /name="password"/, path);
    assert.doesNotMatch(r.body, /import \{ SITES/, path);
  }
  const api = await call(h, "/api/search?q=lipitor");
  assert.equal(api.status, 401);
  assert.match(JSON.parse(api.body).error, /Signed out/);
});

test("the right password sets a 30-day HttpOnly, Secure cookie that opens everything", async () => {
  const h = vercel();
  const r = await login(h, PW);
  assert.equal(r.status, 303);
  assert.equal(r.headers.location, "/");
  assert.match(r.headers["set-cookie"], /HttpOnly/);
  assert.match(r.headers["set-cookie"], /Secure/);
  assert.match(r.headers["set-cookie"], /Max-Age=2592000/);
  const cookie = cookieFrom(r);
  const page = await call(h, "/", { headers: { cookie } });
  assert.equal(page.status, 200);
  assert.match(page.body, /id="searchForm"/);
  const s = await call(h, "/api/search?q=metformin", { headers: { cookie: `other=1; ${cookie}` } });
  assert.equal(JSON.parse(s.body).drug.generic, "metformin");
});

test("a wrong password shows the form again with a message", async () => {
  const r = await login(vercel(), "nope");
  assert.equal(r.status, 401);
  assert.match(r.body, /didn't work/);
  assert.equal(r.headers["set-cookie"], undefined);
});

test("a share link survives sign-in, but only a well-formed one", async () => {
  const h = vercel();
  const ok = await login(h, PW, "&next=%2F&hash=%23import%3DeyJ2Ijox");
  assert.equal(ok.headers.location, "/#import=eyJ2Ijox");
  const bad = await login(h, PW, "&next=%2F%2Fevil.example&hash=%23x%22%3E");
  assert.equal(bad.headers.location, "/", "no open redirect, no injected fragment");
  const wrong = await login(h, "nope", "&hash=%23import%3DeyJ2Ijox");
  assert.match(wrong.body, /id="hash" value="#import=eyJ2Ijox"/);
});

test("changing the password signs everyone out; expired or forged cookies fail", () => {
  const now = Date.UTC(2026, 11, 5);
  const token = makeSession(PW, now);
  assert.ok(sessionOk(token, PW, now));
  assert.ok(!sessionOk(token, "new-password", now));
  assert.ok(!sessionOk(token, PW, now + 31 * 86400 * 1000));
  assert.ok(!sessionOk(token.replace(/.$/, (c) => (c === "A" ? "B" : "A")), PW, now));
  assert.ok(!sessionOk("v1.9999999999.forged", PW, now));
});

test("after 10 wrong tries from one address, even the right password waits", async () => {
  let t = Date.UTC(2026, 11, 5);
  const h = vercel({ now: () => t });
  for (let i = 0; i < 10; i++) await login(h, "wrong" + i);
  const blocked = await login(h, PW);
  assert.equal(blocked.status, 429);
  t += 16 * 60 * 1000;
  assert.equal((await login(h, PW)).status, 303);
});

test("sign out clears the cookie", async () => {
  const r = await call(vercel(), "/logout", { method: "POST" });
  assert.equal(r.status, 303);
  assert.match(r.headers["set-cookie"], /Max-Age=0/);
});

test("locally with no password, it runs open (your own computer only)", async () => {
  const h = createHandler({ env: {}, search: fakeSearch });
  assert.equal((await call(h, "/")).status, 200);
});
