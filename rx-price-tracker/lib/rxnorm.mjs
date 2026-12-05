// NIH RxNorm (https://lhncbc.nlm.nih.gov/RxNav/APIs/RxNormAPIs.html): turns whatever the
// person typed — brand, generic, misspelling, with or without a strength — into the
// generic ingredient(s), every brand name for it, and the strengths it comes in.

import { formOf, strengthKey } from "./strength.mjs";

export const RXNAV = "https://rxnav.nlm.nih.gov/REST";
const enc = encodeURIComponent;

// "Lipitor 20 mg" -> { name: "Lipitor", strengthHint: "20 mg" }
export function splitQuery(raw) {
  const text = String(raw || "").replace(/\s+/g, " ").trim();
  const m = text.match(/\s(\d[\d.\/\s-]*\s*(?:mg|mcg|meq|g|ml|units?|%))\b.*$/i);
  if (!m) return { name: text, strengthHint: null };
  return { name: text.slice(0, m.index).trim(), strengthHint: m[1].trim() };
}

async function findRxcui(name, fetchJson) {
  const d = await fetchJson(`${RXNAV}/rxcui.json?name=${enc(name)}&search=2`);
  return d?.idGroup?.rxnormId?.[0] ?? null;
}

function conceptsOf(data, tty) {
  const groups = data?.relatedGroup?.conceptGroup ?? data?.drugGroup?.conceptGroup ?? [];
  return groups.filter((g) => g.tty === tty).flatMap((g) => g.conceptProperties ?? []);
}

const ingredientCount = (rxName) => rxName.replace(/\[.*\]$/, "").split(" / ").length;
const brandOf = (rxName) => rxName.match(/\[([^\]]+)\]\s*$/)?.[1] ?? null;

export async function resolveDrug(rawQuery, { fetchJson }) {
  const { name, strengthHint } = splitQuery(rawQuery);
  if (!name) throw new Error("Type a medication name.");

  let rxcui = await findRxcui(name, fetchJson);
  let corrected = null;
  let suggestions = [];
  if (!rxcui) {
    const s = await fetchJson(`${RXNAV}/spellingsuggestions.json?name=${enc(name)}`);
    suggestions = s?.suggestionGroup?.suggestionList?.suggestion ?? [];
    if (suggestions.length) {
      rxcui = await findRxcui(suggestions[0], fetchJson);
      if (rxcui) corrected = suggestions[0];
    }
  }
  if (!rxcui) {
    // Catches names RxNorm stores differently, e.g. "Toprol XL" is the brand "Toprol".
    const a = await fetchJson(`${RXNAV}/approximateTerm.json?term=${enc(name)}&maxEntries=5&option=1`);
    const best = (a?.approximateGroup?.candidate ?? []).find((c) => c.source === "RXNORM" && c.name);
    if (best) {
      rxcui = best.rxcui;
      corrected = best.name;
    }
  }
  if (!rxcui) return { found: false, query: name, strengthHint, suggestions };

  const [props, related] = await Promise.all([
    fetchJson(`${RXNAV}/rxcui/${rxcui}/properties.json`),
    fetchJson(`${RXNAV}/rxcui/${rxcui}/related.json?tty=IN+MIN+BN`),
  ]);
  const self = props?.properties;
  if (!self) throw new Error(`RxNorm has no details for concept ${rxcui}`);

  let ingredients;
  let ingredientRxcuis;
  let generic;
  if (self.tty === "IN") {
    ingredients = [self.name];
    ingredientRxcuis = [rxcui];
    generic = self.name;
  } else {
    ingredients = conceptsOf(related, "IN").map((c) => c.name);
    ingredientRxcuis = conceptsOf(related, "IN").map((c) => c.rxcui);
    const min = conceptsOf(related, "MIN")[0]?.name;
    if (self.tty === "MIN") generic = self.name;
    else generic = min ?? ingredients.join(" / ");
  }
  if (ingredients.length === 0) {
    // e.g. a pack or a device: RxNorm knows the name but it is not a single drug we can price.
    return { found: false, query: name, strengthHint, suggestions, reason: `RxNorm lists "${self.name}" but no ingredient for it.` };
  }
  const queriedBrand = self.tty === "BN" ? self.name : null;

  // All products for the generic, keeping only those with exactly these ingredients
  // (so "atorvastatin" does not pull in the atorvastatin + amlodipine combination).
  const drugs = await fetchJson(`${RXNAV}/drugs.json?name=${enc(generic)}`);
  const products = [...conceptsOf(drugs, "SCD"), ...conceptsOf(drugs, "SBD")]
    .filter((c) => ingredientCount(c.name) === ingredients.length)
    .map((c) => ({
      rxcui: c.rxcui,
      name: c.name,
      brand: brandOf(c.name),
      form: formOf(c.name),
      strengthKey: strengthKey(c.name.replace(/\[.*\]$/, "")),
    }));

  const brands = [...new Set([...(queriedBrand ? [queriedBrand] : []), ...products.map((p) => p.brand).filter(Boolean)])];

  return {
    found: true,
    query: name,
    corrected,
    strengthHint,
    strengthHintKey: strengthHint ? strengthKey(strengthHint, false) : null,
    rxcui,
    matchedAs: self.tty === "BN" ? "brand" : "generic",
    queriedBrand,
    generic,
    ingredients,
    ingredientRxcuis,
    brands,
    products,
  };
}
