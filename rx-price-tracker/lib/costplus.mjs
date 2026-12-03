// Mark Cuban Cost Plus Drug Co. public price list. The endpoint returns the whole
// catalog (~2,400 items) when called with no filter, so it is fetched once an hour and
// matched locally — its own name filter is exact-match only and misses "Metoprolol
// Tartrate" when you ask for "metoprolol".
//
// The endpoint now says it is deprecated in favour of api.costplusdrugs.com. If it stops
// answering, this source shows an error on the page rather than going quiet.

import { SourceError } from "./http.mjs";
import { isLongActing, strengthKey } from "./strength.mjs";

export const COSTPLUS_URL = "https://us-central1-costplusdrugs-publicapi.cloudfunctions.net/main";
// Published formula: drug cost + 15% (already inside unit_billing_price) + a pharmacy
// fee per prescription + shipping per order. Figures as reported in 2026; confirm at checkout.
export const COSTPLUS_PHARMACY_FEE = 5;
export const COSTPLUS_SHIPPING = 5.25;
const TTL_MS = 60 * 60 * 1000;

let cache = { at: 0, items: null };
export function _resetCostPlusCache() {
  cache = { at: 0, items: null };
}

export async function costPlusCatalog({ fetchJson, now = Date.now() }) {
  if (cache.items && now - cache.at < TTL_MS) return { items: cache.items, fetchedAt: cache.at };
  const data = await fetchJson(COSTPLUS_URL, { timeoutMs: 60000 });
  if (!Array.isArray(data?.results) || data.results.length === 0) {
    throw new SourceError("Cost Plus price list came back empty or in a new format");
  }
  cache = { at: now, items: data.results };
  return { items: cache.items, fetchedAt: now };
}

const money = (s) => {
  const n = Number(String(s ?? "").replace(/[$,]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const words = (s) => String(s).toLowerCase().match(/[a-z0-9]+/g) ?? [];

// "Tirosint (Levothyroxine Sodium)" (brand) -> generic part "Levothyroxine Sodium"
// "Metformin HCl ER (Osm)"           (generic) -> "Metformin HCl ER"
function genericPart(item) {
  const name = String(item.medication_name ?? "");
  const paren = name.match(/^(.*?)\s*\((.+)\)\s*$/);
  if (!paren) return name;
  return item.brand_generic === "Brand" ? paren[2] : paren[1];
}

export function matchCostPlus(items, drug) {
  const brandSet = new Set(drug.brands.map((b) => b.toLowerCase()));
  const ingredientWords = drug.ingredients.map(words);
  return items
    .filter((item) => {
      const parts = genericPart(item).split("-").map(words);
      const sameIngredients =
        parts.length === ingredientWords.length &&
        ingredientWords.every((need) => parts.some((have) => need.every((w) => have.includes(w))));
      const brandHit = brandSet.has(String(item.brand_name ?? "").toLowerCase()) && parts.length === ingredientWords.length;
      return sameIngredients || brandHit;
    })
    .map((item) => {
      const perUnit = money(item.unit_billing_price);
      const label = `${item.medication_name} ${item.strength} ${item.form}`.replace(/\s+/g, " ").trim();
      return {
        source: "costplus",
        seller: "Mark Cuban Cost Plus Drugs",
        description: label,
        brandOrGeneric: item.brand_generic === "Brand" ? "Brand" : "Generic",
        brandName: item.brand_name || null,
        strengthKey: strengthKey(item.strength, isLongActing(`${item.medication_name} ${item.form}`)),
        perUnit,
        fixedFees: COSTPLUS_PHARMACY_FEE + COSTPLUS_SHIPPING,
        feeNote: `incl. $${COSTPLUS_PHARMACY_FEE.toFixed(2)} pharmacy fee + $${COSTPLUS_SHIPPING.toFixed(2)} shipping (shipping is per order)`,
        url: item.url,
        kind: "buyable",
        mailOrder: true,
      };
    })
    .filter((o) => o.perUnit !== null);
}
