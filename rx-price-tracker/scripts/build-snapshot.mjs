#!/usr/bin/env node
// Builds dist/medication-prices-snapshot.html: the same page with prices for a list of
// common medications baked in, so it works with no server (e.g. opened on a phone or
// shared as a link). Prices are as of the day it is built — rebuild to refresh.
//
//   node scripts/build-snapshot.mjs                 uses the default list below
//   node scripts/build-snapshot.mjs Lipitor Eliquis  only these

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { searchPrices } from "../lib/search.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

// Medications commonly prescribed to older adults; brand or generic both work.
const DEFAULT = [
  "atorvastatin", "rosuvastatin", "simvastatin", "pravastatin", "ezetimibe",
  "lisinopril", "losartan", "valsartan", "amlodipine", "metoprolol", "carvedilol",
  "hydrochlorothiazide", "furosemide", "spironolactone", "diltiazem", "hydralazine", "Lotrel",
  "metformin", "glipizide", "Januvia", "Jardiance", "Farxiga",
  "levothyroxine", "omeprazole", "pantoprazole", "famotidine",
  "Eliquis", "Xarelto", "clopidogrel", "warfarin",
  "gabapentin", "sertraline", "escitalopram", "citalopram", "duloxetine", "trazodone", "bupropion", "mirtazapine", "buspirone", "venlafaxine",
  "donepezil", "memantine", "tamsulosin", "finasteride", "oxybutynin", "Gemtesa", "Myrbetriq",
  "alendronate", "allopurinol", "meloxicam", "prednisone", "montelukast", "potassium chloride", "levetiracetam",
];

const names = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT;
const drugs = [];
const index = {};
const failures = [];
let sources = [];

for (const name of names) {
  let res;
  try {
    res = await searchPrices(name);
  } catch (err) {
    failures.push(`${name}: ${err.message}`);
    continue;
  }
  if (!res.drug.found) {
    failures.push(`${name}: RxNorm did not recognise it`);
    continue;
  }
  const broken = res.sources.filter((s) => !s.ok);
  if (broken.length) failures.push(`${name}: ${broken.map((s) => `${s.name} — ${s.error}`).join("; ")}`);
  sources = res.sources.map((s) => ({ ...s, count: undefined }));

  const key = res.drug.generic.toLowerCase();
  let i = index[key];
  if (i === undefined) {
    i = drugs.length;
    const { generic, ingredients, brands, products } = res.drug;
    drugs.push({
      drug: { found: true, generic, ingredients, brands, products: [...new Set(products.map((p) => p.strengthKey))].map((strengthKey) => ({ strengthKey })) },
      offers: res.offers,
      alternatives: res.alternatives,
    });
  }
  for (const alias of [key, name.toLowerCase(), ...res.drug.brands.map((b) => b.toLowerCase())]) index[alias] ??= i;
  const found = res.offers.filter((o) => o.kind === "buyable").length;
  console.log(`${name.padEnd(20)} → ${res.drug.generic} (${found} Cost Plus, ${res.offers.length - found} NADAC)`);
  await new Promise((r) => setTimeout(r, 250)); // be polite to the public APIs
}

if (failures.length) {
  console.error(`\n${failures.length} problem(s):\n  ${failures.join("\n  ")}`);
}
if (drugs.length === 0) {
  console.error("Nothing to write: every lookup failed.");
  process.exit(1);
}

const snapshot = { generatedAt: new Date().toISOString(), drugs, index, sources };
const page = await readFile(join(root, "public/index.html"), "utf8");
const sites = (await readFile(join(root, "public/sites.js"), "utf8")).replace(/^export /gm, "");
const json = JSON.stringify(snapshot).replace(/</g, "\\u003c");

const IMPORT_LINE = /^import \{[^}]+\} from "\.\/sites\.js"; \/\/ @@SITES@@$/m;
const SNAP_TAG = '<script type="application/json" id="snapshot">null</script>';
if (!IMPORT_LINE.test(page) || !page.includes(SNAP_TAG)) {
  throw new Error("public/index.html no longer has the markers this script replaces (@@SITES@@ import, snapshot tag).");
}
const out = page.replace(SNAP_TAG, () => `<script type="application/json" id="snapshot">${json}</script>`).replace(IMPORT_LINE, () => sites);

await mkdir(join(root, "dist"), { recursive: true });
const file = join(root, "dist/medication-prices-snapshot.html");
await writeFile(file, out);
console.log(`\nWrote ${file} (${drugs.length} medications, ${(out.length / 1024).toFixed(0)} KB)`);
if (failures.length) process.exitCode = 2;
