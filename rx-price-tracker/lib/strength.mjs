// Every source writes strength differently:
//   RxNorm   "amlodipine 10 MG / benazepril hydrochloride 20 MG Oral Capsule"
//   NADAC    "AMLODIPINE-BENAZEPRIL 10-20 MG CAP"
//   CostPlus "10mg-20mg" or "5-40mg" or "2.5 mg"
// They are compared on one key: the numbers in order, the first unit, and whether the
// product is a long-acting (extended / delayed release) version.

const UNIT = /(mcg|mg|meq|unt|units?|ml|g|%)\b/i;
const NUM = /\d+(?:\.\d+)?/g;
const LONG_ACTING = /extended|delayed|\b(er|xr|xl|sr|cr|la|dr|ec)\b|\b(12|24) hr\b/i;

export function isLongActing(text) {
  return LONG_ACTING.test(text || "");
}

// Liquids: "20 MG/5 ML", "4 MG/ML", "500mg/5mL" all become a per-mL concentration.
const PER_ML = /(\d+(?:\.\d+)?)\s*(mg|mcg|unt|units?)\s*\/\s*(\d+(?:\.\d+)?)?\s*ml\b/i;

export function strengthOf(text) {
  if (!text) return null;
  // "24 HR", "12 HR" and "30-DAY" describe release or pack size, not strength.
  const cleaned = String(text).replace(/\b(12|24)\s*hr\b/gi, " ").replace(/\b\d+-day\b/gi, " ");
  const liquid = cleaned.match(PER_ML);
  if (liquid) {
    const unit = liquid[2].toLowerCase().startsWith("unit") ? "unt" : liquid[2].toLowerCase();
    const perMl = Number(liquid[1]) / Number(liquid[3] || 1);
    return { nums: [String(Math.round(perMl * 1000) / 1000)], unit: `${unit}/ml` };
  }
  const nums = (cleaned.match(NUM) || []).map((n) => String(Number(n)));
  if (nums.length === 0) return null;
  const unitMatch = cleaned.match(UNIT);
  // NADAC sometimes truncates the unit ("AMLODIPINE-BENAZEPRIL 2.5-10"); those are mg.
  let unit = unitMatch ? unitMatch[1].toLowerCase() : "mg";
  if (unit === "unit" || unit === "units") unit = "unt";
  return { nums, unit };
}

export function strengthKey(text, longActing = isLongActing(text)) {
  const s = strengthOf(text);
  if (!s) return null;
  return `${s.nums.join("/")}${s.unit}${longActing ? "|ER" : ""}`;
}

export function strengthLabel(key) {
  if (!key) return "Unknown strength";
  const [main, er] = key.split("|");
  const m = main.match(/^([\d./]+)(.*)$/);
  if (!m) return main;
  const unit = m[2].replace(/^unt/, "units").replace("/ml", " per mL");
  return `${m[1]} ${unit}`.trim() + (er ? " ER" : "");
}

// "atorvastatin 10 MG Oral Tablet" -> "Oral Tablet"; used only for display.
export function formOf(rxnormName) {
  const m = String(rxnormName).match(/(?:MG|MCG|ML|UNT|MEQ|%)\s+(?!\/)([A-Za-z][A-Za-z ,-]*?)(?:\s*\[|$)/);
  return m ? m[1].trim() : "";
}
