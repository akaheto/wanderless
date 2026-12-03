import { test } from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../lib/app.mjs";

function call(handler, url, headers = {}) {
  return new Promise((resolve) => {
    const res = {
      writeHead(status, h) {
        this.status = status;
        this.headers = h;
      },
      end(body) {
        resolve({ status: this.status, headers: this.headers, body: String(body) });
      },
    };
    handler({ url, headers }, res);
  });
}
const basic = (pw, user = "mom") => "Basic " + Buffer.from(`${user}:${pw}`).toString("base64");
const fakeSearch = async (q) => ({ drug: { found: true, generic: q }, offers: [], sources: [] });

test("on Vercel with no password set, nothing is served", async () => {
  const h = createHandler({ env: { VERCEL: "1" }, search: fakeSearch });
  for (const path of ["/", "/sites.js", "/api/search?q=lipitor"]) {
    const r = await call(h, path);
    assert.equal(r.status, 503, path);
    assert.match(r.body, /APP_PASSWORD/);
  }
});

test("with a password, every path asks for it", async () => {
  const h = createHandler({ env: { VERCEL: "1", APP_PASSWORD: "blue-heron-42" }, search: fakeSearch });
  for (const path of ["/", "/index.html", "/sites.js", "/api/search?q=lipitor", "/nope"]) {
    const r = await call(h, path);
    assert.equal(r.status, 401, path);
    assert.match(r.headers["www-authenticate"], /^Basic /);
  }
  assert.equal((await call(h, "/", { authorization: basic("wrong") })).status, 401);
  assert.equal((await call(h, "/", { authorization: "Bearer blue-heron-42" })).status, 401);
});

test("the right password opens the page and the search; any user name works", async () => {
  const h = createHandler({ env: { VERCEL: "1", APP_PASSWORD: "blue-heron-42" }, search: fakeSearch });
  const page = await call(h, "/", { authorization: basic("blue-heron-42") });
  assert.equal(page.status, 200);
  assert.match(page.body, /Medication price check/);
  const s = await call(h, "/api/search?q=metformin", { authorization: basic("blue-heron-42", "") });
  assert.equal(s.status, 200);
  assert.equal(JSON.parse(s.body).drug.generic, "metformin");
});

test("a password containing a colon still works", async () => {
  const h = createHandler({ env: { APP_PASSWORD: "a:b:c" }, search: fakeSearch });
  assert.equal((await call(h, "/", { authorization: basic("a:b:c") })).status, 200);
});

test("locally with no password, it runs open (your own computer only)", async () => {
  const h = createHandler({ env: {}, search: fakeSearch });
  assert.equal((await call(h, "/")).status, 200);
});
