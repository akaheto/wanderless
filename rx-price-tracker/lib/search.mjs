// One search: resolve the name, then ask every price source at once. A source that
// fails is reported with its error next to the others' results — never dropped silently.

import { fetchJson as realFetchJson } from "./http.mjs";
import { resolveDrug } from "./rxnorm.mjs";
import { costPlusCatalog, matchCostPlus } from "./costplus.mjs";
import { nadacOffers } from "./nadac.mjs";
import { sameClassOptions } from "./alternatives.mjs";

export const SOURCES = [
  {
    id: "costplus",
    name: "Mark Cuban Cost Plus Drugs",
    run: async (drug, ctx) => {
      const { items, fetchedAt } = await costPlusCatalog(ctx);
      return { offers: matchCostPlus(items, drug), asOf: new Date(fetchedAt).toISOString().slice(0, 10) };
    },
  },
  {
    id: "nadac",
    name: "Medicaid NADAC (pharmacy cost)",
    run: async (drug, ctx) => {
      const { offers, asOf } = await nadacOffers(drug, ctx);
      return { offers, asOf };
    },
  },
];

export async function searchPrices(query, { fetchJson = realFetchJson, now = Date.now() } = {}) {
  const ctx = { fetchJson, now };
  const drug = await resolveDrug(query, ctx);
  if (!drug.found) return { drug, offers: [], sources: [], generatedAt: new Date(now).toISOString() };

  const settled = await Promise.allSettled(SOURCES.map((s) => s.run(drug, ctx)));
  const sources = SOURCES.map((s, i) => {
    const r = settled[i];
    return r.status === "fulfilled"
      ? { id: s.id, name: s.name, ok: true, count: r.value.offers.length, asOf: r.value.asOf }
      : { id: s.id, name: s.name, ok: false, error: r.reason?.message || String(r.reason) };
  });
  const offers = settled.flatMap((r) => (r.status === "fulfilled" ? r.value.offers : []));

  // Same-class options need the Cost Plus catalog; if that or RxClass fails, say so.
  let alternatives = null;
  try {
    const { items } = await costPlusCatalog(ctx);
    alternatives = await sameClassOptions(drug, items, ctx);
  } catch (err) {
    sources.push({ id: "rxclass", name: "Same-class options (NIH RxClass)", ok: false, error: err?.message || String(err) });
  }
  return { drug, offers, alternatives, sources, generatedAt: new Date(now).toISOString() };
}
