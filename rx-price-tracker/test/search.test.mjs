import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { searchPrices } from "../lib/search.mjs";
import { resolveDrug, splitQuery } from "../lib/rxnorm.mjs";
import { matchCostPlus, _resetCostPlusCache } from "../lib/costplus.mjs";
import { _resetNadacCache } from "../lib/nadac.mjs";
import { SourceError } from "../lib/http.mjs";
import { fakeFetchJson, COSTPLUS_ITEMS } from "./fake-apis.mjs";

beforeEach(() => {
  _resetCostPlusCache();
  _resetNadacCache();
});

test("a strength typed after the name is split off as a hint", () => {
  assert.deepEqual(splitQuery("Lipitor 20 mg"), { name: "Lipitor", strengthHint: "20 mg" });
  assert.deepEqual(splitQuery("  metformin  "), { name: "metformin", strengthHint: null });
});

test("a brand name resolves to its generic", async () => {
  const d = await resolveDrug("Lipitor 20 mg", { fetchJson: fakeFetchJson() });
  assert.equal(d.found, true);
  assert.equal(d.matchedAs, "brand");
  assert.equal(d.generic, "atorvastatin");
  assert.equal(d.strengthHintKey, "20mg");
  assert.deepEqual(d.brands, ["Lipitor"]);
});

test("a generic name lists its brands but not combination products", async () => {
  const d = await resolveDrug("atorvastatin", { fetchJson: fakeFetchJson() });
  assert.equal(d.matchedAs, "generic");
  assert.deepEqual(d.brands, ["Lipitor"]);
  assert.ok(d.products.every((p) => !p.name.includes(" / ")));
});

test("a misspelling is corrected through RxNorm's suggestions", async () => {
  const d = await resolveDrug("eliqus", { fetchJson: fakeFetchJson() });
  assert.equal(d.corrected, "eliquis");
  assert.equal(d.generic, "apixaban");
});

test("a name RxNorm stores differently is found by approximate match", async () => {
  const d = await resolveDrug("Toprol XL", { fetchJson: fakeFetchJson() });
  assert.equal(d.generic, "metoprolol");
  assert.equal(d.queriedBrand, "Toprol");
  assert.equal(d.products[0].strengthKey, "25mg|ER");
});

test("an unknown name says so instead of guessing", async () => {
  const d = await resolveDrug("zzzz", { fetchJson: fakeFetchJson() });
  assert.equal(d.found, false);
});

test("Cost Plus matching: same ingredients only, brand-name items included", () => {
  const drug = { ingredients: ["atorvastatin"], brands: ["Lipitor"] };
  const names = matchCostPlus(COSTPLUS_ITEMS, drug).map((o) => o.description);
  assert.deepEqual(names, ["Atorvastatin 20mg Tablet", "Atorvastatin 40mg Tablet"]);

  const meto = matchCostPlus(COSTPLUS_ITEMS, { ingredients: ["metoprolol"], brands: ["Lopressor"] });
  assert.deepEqual(meto.map((o) => o.description), ["Metoprolol Tartrate 50mg Tablet"]);

  const levo = matchCostPlus(COSTPLUS_ITEMS, { ingredients: ["levothyroxine"], brands: ["Synthroid"] });
  assert.equal(levo.length, 1);
  assert.equal(levo[0].brandOrGeneric, "Brand");

  assert.equal(matchCostPlus(COSTPLUS_ITEMS, { ingredients: ["insulin glargine"], brands: [] }).length, 0);
});

test("Cost Plus total = per-pill price × pills + pharmacy fee + shipping", () => {
  const [o] = matchCostPlus(COSTPLUS_ITEMS, { ingredients: ["atorvastatin"], brands: [] });
  assert.equal(o.perUnit, 0.0137);
  assert.equal(Math.round((o.perUnit * 90 + o.fixedFees) * 100) / 100, 11.48);
});

test("full search merges Cost Plus and NADAC for the same strength", async () => {
  const r = await searchPrices("Lipitor 20 mg", { fetchJson: fakeFetchJson() });
  assert.deepEqual(r.sources.map((s) => [s.id, s.ok]), [["costplus", true], ["nadac", true]]);
  const at20 = r.offers.filter((o) => o.strengthKey === "20mg");
  assert.deepEqual(at20.map((o) => o.source).sort(), ["costplus", "nadac", "nadac"]);
  const generic = at20.find((o) => o.source === "nadac" && o.brandOrGeneric === "Generic");
  assert.equal(generic.perUnit, 0.02841, "duplicate NDCs collapse to the lowest cost");
  assert.equal(generic.ndcCount, 2);
  assert.ok(!r.offers.some((o) => o.description.includes("AMLODIPINE")), "combination rows are excluded");
});

test("a failing source is reported, and the other source still answers", async () => {
  const fetchJson = fakeFetchJson({
    costplus: () => {
      throw new SourceError("us-central1-costplusdrugs-publicapi.cloudfunctions.net answered HTTP 410");
    },
  });
  const r = await searchPrices("Lipitor", { fetchJson });
  const cp = r.sources.find((s) => s.id === "costplus");
  assert.equal(cp.ok, false);
  assert.match(cp.error, /HTTP 410/);
  assert.ok(r.offers.length > 0 && r.offers.every((o) => o.source === "nadac"));
});

test("a Cost Plus response in an unexpected shape is an error, not an empty result", async () => {
  const r = await searchPrices("Lipitor", { fetchJson: fakeFetchJson({ costplus: () => ({ items: [] }) }) });
  const cp = r.sources.find((s) => s.id === "costplus");
  assert.equal(cp.ok, false);
  assert.match(cp.error, /new format/);
});

test("if RxNorm itself is down, the search fails loudly", async () => {
  const fetchJson = async () => {
    throw new SourceError("rxnav.nlm.nih.gov answered HTTP 503");
  };
  await assert.rejects(searchPrices("Lipitor", { fetchJson }), /HTTP 503/);
});

test("same-class options: other drugs in the drug's own class that Cost Plus sells", async () => {
  const r = await searchPrices("atorvastatin", { fetchJson: fakeFetchJson() });
  assert.equal(r.alternatives.className, "HMG CoA reductase inhibitors");
  assert.deepEqual(r.alternatives.items.map((x) => x.name), ["simvastatin"], "itself and drugs Cost Plus lacks are left out");
  assert.equal(r.alternatives.items[0].perUnit, 0.0115);
  assert.ok(r.sources.every((s) => s.ok));
});

test("a drug with no class listed gets no options, and no error", async () => {
  const r = await searchPrices("eliqus", { fetchJson: fakeFetchJson() });
  assert.equal(r.alternatives, null);
  assert.ok(r.sources.every((s) => s.ok));
});
