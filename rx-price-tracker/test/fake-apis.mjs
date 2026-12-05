// A stand-in for the network: answers the exact URLs the code asks for with trimmed
// copies of real responses (recorded 2026-12-03). Anything unexpected fails loudly.

import { SourceError } from "../lib/http.mjs";

const concept = (rxcui, name, tty) => ({ rxcui, name, tty });
const group = (tty, items) => ({ tty, conceptProperties: items });

const RX = {
  "rxcui.json?name=Lipitor&search=2": { idGroup: { rxnormId: ["153165"] } },
  "rxcui.json?name=atorvastatin&search=2": { idGroup: { rxnormId: ["83367"] } },
  "rxcui.json?name=eliqus&search=2": { idGroup: {} },
  "spellingsuggestions.json?name=eliqus": { suggestionGroup: { suggestionList: { suggestion: ["eliquis"] } } },
  "rxcui.json?name=eliquis&search=2": { idGroup: { rxnormId: ["1364435"] } },
  "rxcui.json?name=zzzz&search=2": { idGroup: {} },
  "spellingsuggestions.json?name=zzzz": { suggestionGroup: { suggestionList: null } },
  "approximateTerm.json?term=zzzz&maxEntries=5&option=1": { approximateGroup: { inputTerm: null } },
  "rxcui.json?name=Toprol XL&search=2": { idGroup: {} },
  "spellingsuggestions.json?name=Toprol XL": { suggestionGroup: { suggestionList: {} } },
  "approximateTerm.json?term=Toprol XL&maxEntries=5&option=1": { approximateGroup: { candidate: [{ rxcui: "865575", source: "MMSL" }, { rxcui: "865575", name: "Toprol", source: "RXNORM" }] } },
  "rxcui/865575/properties.json": { properties: { rxcui: "865575", name: "Toprol", tty: "BN" } },
  "rxcui/865575/related.json?tty=IN+MIN+BN": { relatedGroup: { conceptGroup: [group("BN", [concept("865575", "Toprol", "BN")]), group("IN", [concept("6918", "metoprolol", "IN")])] } },
  "drugs.json?name=metoprolol": { drugGroup: { conceptGroup: [group("SBD", [concept("866427", "24 HR metoprolol succinate 25 MG Extended Release Oral Tablet [Toprol]", "SBD")])] } },
  "rxcui/153165/properties.json": { properties: { rxcui: "153165", name: "Lipitor", tty: "BN" } },
  "rxcui/83367/properties.json": { properties: { rxcui: "83367", name: "atorvastatin", tty: "IN" } },
  "rxcui/1364435/properties.json": { properties: { rxcui: "1364435", name: "Eliquis", tty: "BN" } },
  "rxcui/153165/related.json?tty=IN+MIN+BN": { relatedGroup: { conceptGroup: [group("BN", [concept("153165", "Lipitor", "BN")]), group("IN", [concept("83367", "atorvastatin", "IN")]), { tty: "MIN" }] } },
  "rxcui/83367/related.json?tty=IN+MIN+BN": { relatedGroup: { conceptGroup: [group("BN", [concept("153165", "Lipitor", "BN"), concept("1", "Caduet", "BN")]), group("IN", [concept("83367", "atorvastatin", "IN")])] } },
  "rxcui/1364435/related.json?tty=IN+MIN+BN": { relatedGroup: { conceptGroup: [group("BN", [concept("1364435", "Eliquis", "BN")]), group("IN", [concept("1364430", "apixaban", "IN")])] } },
  "drugs.json?name=atorvastatin": {
    drugGroup: {
      conceptGroup: [
        group("SCD", [concept("617310", "atorvastatin 20 MG Oral Tablet", "SCD"), concept("617311", "atorvastatin 40 MG Oral Tablet", "SCD"), concept("9", "amlodipine 5 MG / atorvastatin 20 MG Oral Tablet", "SCD")]),
        group("SBD", [concept("617318", "atorvastatin 20 MG Oral Tablet [Lipitor]", "SBD"), concept("8", "amlodipine 5 MG / atorvastatin 20 MG Oral Tablet [Caduet]", "SBD")]),
      ],
    },
  },
  "rxclass/class/byRxcui.json?rxcui=83367&relaSource=ATC": { rxclassDrugInfoList: { rxclassDrugInfo: [
    { minConcept: { name: "amlodipine / atorvastatin" }, rxclassMinConceptItem: { classId: "C10BX", className: "Lipid modifying agents in combination" } },
    { minConcept: { name: "atorvastatin" }, rxclassMinConceptItem: { classId: "C10AA", className: "HMG CoA reductase inhibitors" } },
  ] } },
  "rxclass/classMembers.json?classId=C10AA&relaSource=ATC&ttys=IN": { drugMemberGroup: { drugMember: [
    { minConcept: { name: "atorvastatin" } }, { minConcept: { name: "simvastatin" } }, { minConcept: { name: "cerivastatin" } },
  ] } },
  "rxclass/class/byRxcui.json?rxcui=1364430&relaSource=ATC": { rxclassDrugInfoList: {} },
  "drugs.json?name=apixaban": { drugGroup: { conceptGroup: [group("SBD", [concept("1364441", "apixaban 5 MG Oral Tablet [Eliquis]", "SBD")])] } },
};

export const COSTPLUS_ITEMS = [
  { medication_name: "Atorvastatin", brand_name: "Lipitor", brand_generic: "Generic", strength: "20mg", form: "Tablet", unit_billing_price: "$0.0137", url: "https://www.costplusdrugs.com/medications/atorvastatin-20mg-tablet/" },
  { medication_name: "Atorvastatin", brand_name: "Lipitor", brand_generic: "Generic", strength: "40mg", form: "Tablet", unit_billing_price: "$0.0224", url: "https://www.costplusdrugs.com/medications/atorvastatin-40mg-tablet/" },
  { medication_name: "Amlodipine-Atorvastatin", brand_name: "Caduet", brand_generic: "Generic", strength: "5-20mg", form: "Tablet", unit_billing_price: "$0.50", url: "x" },
  { medication_name: "Simvastatin", brand_name: "Zocor", brand_generic: "Generic", strength: "20mg", form: "Tablet", unit_billing_price: "$0.0115", url: "https://www.costplusdrugs.com/medications/simvastatin-20mg-tablet/" },
  { medication_name: "Metoprolol Tartrate", brand_name: "Lopressor", brand_generic: "Generic", strength: "50mg", form: "Tablet", unit_billing_price: "$0.0150", url: "x" },
  { medication_name: "Metoprolol-Hydrochlorothiazide", brand_name: "Lopressor HCT", brand_generic: "Generic", strength: "50-25mg", form: "Tablet", unit_billing_price: "$0.7369", url: "x" },
  { medication_name: "Tirosint (Levothyroxine Sodium)", brand_name: "", brand_generic: "Brand", strength: "50mcg", form: "Carton of 30 Capsules", unit_billing_price: "$1.7250", url: "x" },
  { medication_name: "Insulin Pen Needle", brand_name: "UltiCare", brand_generic: "Generic", strength: "31g x 8 mm", form: "Box", unit_billing_price: "$0.14", url: "x" },
];

const NADAC_SEARCH = { results: [{ identifier: "ds2025", title: "NADAC (National Average Drug Acquisition Cost) 2025" }, { identifier: "ds2026", title: "NADAC (National Average Drug Acquisition Cost) 2026" }, { identifier: "cmp", title: "NADAC Comparison" }] };
const nadacRow = (ndc_description, nadac_per_unit, classification = "G") => ({ ndc_description, nadac_per_unit: String(nadac_per_unit), pricing_unit: "EA", effective_date: "2026-11-18", as_of_date: "2026-12-02", classification_for_rate_setting: classification });
const NADAC_ROWS = {
  "ATORVASTATIN %": [nadacRow("ATORVASTATIN 20 MG TABLET", 0.02841), nadacRow("ATORVASTATIN 20 MG TABLET", 0.0301), nadacRow("ATORVASTATIN CALCIUM-AMLODIPINE 20-5 MG", 0.9)],
  "LIPITOR %": [nadacRow("LIPITOR 20 MG TABLET", 19.05828, "B")],
  "CADUET %": [],
  "APIXABAN %": [],
  "ELIQUIS %": [nadacRow("ELIQUIS 5 MG TABLET", 5.52099, "B")],
};

export function fakeFetchJson({ costplus = () => ({ results: COSTPLUS_ITEMS }), calls = [] } = {}) {
  return async (url) => {
    calls.push(url);
    const u = new URL(url);
    if (u.host === "rxnav.nlm.nih.gov") {
      const key = decodeURIComponent(url.slice("https://rxnav.nlm.nih.gov/REST/".length));
      if (key in RX) return structuredClone(RX[key]);
      throw new Error(`fake RxNorm has no answer for ${key}`);
    }
    if (u.host === "us-central1-costplusdrugs-publicapi.cloudfunctions.net") return costplus();
    if (u.host === "data.medicaid.gov") {
      if (u.pathname.endsWith("/search")) return NADAC_SEARCH;
      if (u.pathname.includes("/datastore/query/ds2026/")) {
        if (u.searchParams.get("sorts[0][property]") === "as_of_date") return { results: [{ as_of_date: "2026-12-02" }] };
        const prefix = u.searchParams.get("conditions[0][value]");
        assert(u.searchParams.get("conditions[1][value]") === "2026-12-02", "NADAC must be filtered to the latest weekly file");
        return { results: NADAC_ROWS[prefix] ?? [] };
      }
    }
    throw new SourceError(`fake network: unexpected ${url}`);
  };
}

function assert(ok, msg) {
  if (!ok) throw new Error(msg);
}
