import { test } from "node:test";
import assert from "node:assert/strict";
import { linksFor, slugify, SITES } from "../public/sites.js";

test("drug names become URL slugs", () => {
  assert.equal(slugify("atorvastatin"), "atorvastatin");
  assert.equal(slugify("amlodipine / benazepril"), "amlodipine-benazepril");
  assert.equal(slugify("Toprol XL"), "toprol-xl");
});

test("every site gets a link; coupon sites also get the brand page", () => {
  const links = linksFor({ generic: "atorvastatin", brands: ["Lipitor"], queriedBrand: "Lipitor" });
  assert.equal(links.length, SITES.length);
  const goodrx = links.find((l) => l.id === "goodrx");
  assert.equal(goodrx.url, "https://www.goodrx.com/atorvastatin");
  assert.equal(goodrx.brandUrl, "https://www.goodrx.com/lipitor");
  for (const l of links) assert.match(l.url, /^https:\/\//);
});

test("names with odd characters are encoded, not injected into the URL", () => {
  const [, , , , , , amazon] = linksFor({ generic: 'a&b"<x>', brands: [] });
  assert.ok(!amazon.url.includes("<") && !amazon.url.includes('"'));
});

test("a drug sold only as a brand links to the brand page first (vibegron → Gemtesa)", () => {
  const links = linksFor({ generic: "vibegron", brands: ["Gemtesa"] }, { brandOnly: true });
  const goodrx = links.find((l) => l.id === "goodrx");
  assert.equal(goodrx.url, "https://www.goodrx.com/gemtesa");
  assert.equal(goodrx.brandUrl, "https://www.goodrx.com/vibegron");
  assert.match(goodrx.searchUrl, /site%3Agoodrx\.com%20Gemtesa/);
});

test("when a generic is sold, the generic page stays first", () => {
  const [goodrx] = linksFor({ generic: "atorvastatin", brands: ["Lipitor"] });
  assert.equal(goodrx.url, "https://www.goodrx.com/atorvastatin");
  assert.equal(goodrx.brandUrl, "https://www.goodrx.com/lipitor");
});
