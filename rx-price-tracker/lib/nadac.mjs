// Medicaid NADAC — National Average Drug Acquisition Cost. Updated weekly by CMS, it is
// what retail pharmacies on average PAY for a drug. It is not a price you can buy at,
// but it is the best public yardstick: a cash price within a few dollars of it is a
// good deal; one many times higher is worth shopping around.

import { SourceError } from "./http.mjs";
import { strengthKey } from "./strength.mjs";

export const MEDICAID = "https://data.medicaid.gov/api/1";
const TITLE = /^NADAC \(National Average Drug Acquisition Cost\) (\d{4})$/;
const TTL_MS = 6 * 60 * 60 * 1000;
const enc = encodeURIComponent;

let cache = { at: 0, dataset: null, asOf: null };
export function _resetNadacCache() {
  cache = { at: 0, dataset: null, asOf: null };
}

function queryUrl(datasetId, params) {
  const qs = Object.entries(params)
    .map(([k, v]) => `${enc(k)}=${enc(v)}`)
    .join("&");
  return `${MEDICAID}/datastore/query/${datasetId}/0?${qs}`;
}

// Finds this year's NADAC dataset and the date of its newest weekly file. Early in a
// year the new dataset can exist with no rows yet, so it falls back to the previous one.
export async function latestNadac({ fetchJson, now = Date.now() }) {
  if (cache.dataset && now - cache.at < TTL_MS) return cache;
  const search = await fetchJson(`${MEDICAID}/search?fulltext=${enc("NADAC National Average Drug Acquisition Cost")}&page-size=50`);
  const results = Array.isArray(search?.results) ? search.results : Object.values(search?.results ?? {});
  const yearly = results
    .map((r) => ({ id: r.identifier, year: Number(r.title?.match(TITLE)?.[1]) }))
    .filter((r) => r.year)
    .sort((a, b) => b.year - a.year);
  if (yearly.length === 0) throw new SourceError("data.medicaid.gov: could not find the NADAC dataset");

  for (const ds of yearly.slice(0, 2)) {
    const d = await fetchJson(queryUrl(ds.id, { limit: 1, "sorts[0][property]": "as_of_date", "sorts[0][order]": "desc", "properties[0]": "as_of_date" }));
    const asOf = d?.results?.[0]?.as_of_date;
    if (asOf) {
      cache = { at: now, dataset: ds, asOf };
      return cache;
    }
  }
  throw new SourceError("data.medicaid.gov: the NADAC dataset has no rows");
}

// NADAC names products in capitals, combinations joined by "-":
//   "ATORVASTATIN 40 MG TABLET", "AMLODIPINE-BENAZEPRIL 10-20 MG CAP", "ELIQUIS 5 MG TABLET"
export function nadacPrefixes(drug) {
  const generic = drug.ingredients.length > 1 ? drug.ingredients.join("-") : drug.ingredients[0];
  return [...new Set([generic, ...drug.brands].map((s) => s.toUpperCase()))];
}

function namePart(description) {
  return description.split(/\s\d/)[0];
}

export async function nadacOffers(drug, { fetchJson, now = Date.now() }) {
  const { dataset, asOf } = await latestNadac({ fetchJson, now });
  const brandSet = new Set(drug.brands.map((b) => b.toUpperCase()));
  const pages = await Promise.all(
    nadacPrefixes(drug).map((prefix) =>
      fetchJson(
        queryUrl(dataset.id, {
          "conditions[0][property]": "ndc_description",
          "conditions[0][value]": `${prefix} %`,
          "conditions[0][operator]": "like",
          "conditions[1][property]": "as_of_date",
          "conditions[1][value]": asOf,
          limit: 500,
        }),
      ),
    ),
  );

  const byDescription = new Map();
  for (const row of pages.flatMap((p) => p?.results ?? [])) {
    const name = namePart(row.ndc_description);
    const isBrandRow = [...brandSet].some((b) => name.startsWith(b));
    // "AMLODIPINE BESYLATE-BENAZEPRIL" must not count as plain amlodipine.
    if (!isBrandRow && name.split("-").length !== drug.ingredients.length) continue;
    const perUnit = Number(row.nadac_per_unit);
    if (!Number.isFinite(perUnit) || perUnit <= 0) continue;
    const prev = byDescription.get(row.ndc_description);
    if (prev) {
      prev.ndcCount += 1;
      prev.perUnit = Math.min(prev.perUnit, perUnit);
      continue;
    }
    byDescription.set(row.ndc_description, {
      source: "nadac",
      seller: "What pharmacies pay (NADAC)",
      description: row.ndc_description,
      brandOrGeneric: String(row.classification_for_rate_setting).startsWith("B") ? "Brand" : "Generic",
      brandName: null,
      strengthKey: strengthKey(row.ndc_description),
      perUnit,
      pricingUnit: row.pricing_unit,
      fixedFees: 0,
      feeNote: `pharmacy acquisition cost per ${String(row.pricing_unit).toLowerCase()}, effective ${row.effective_date}`,
      url: "https://data.medicaid.gov/dataset/" + dataset.id,
      kind: "benchmark",
      ndcCount: 1,
    });
  }
  return { offers: [...byDescription.values()], asOf, dataset };
}
