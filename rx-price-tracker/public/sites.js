// Sites that do not allow automated price lookups (or need her ZIP code, membership or
// login). The tracker never fetches them: it builds a link that opens the site's page for
// the drug, and you type the price you see into the log.
//
// Direct-page patterns can change. If one lands on a "not found" or home page, use the
// site's own search box — the name to type is shown next to each link.

export function slugify(name) {
  return String(name)
    .toLowerCase()
    .replace(/\s*\/\s*/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const q = (s) => encodeURIComponent(s);
const siteSearch = (domain, s) => `https://www.google.com/search?q=${q(`site:${domain} ${s} price`)}`;

export const SITES = [
  { id: "goodrx", domain: "goodrx.com", name: "GoodRx", group: "coupon", url: (n) => `https://www.goodrx.com/${slugify(n)}`, note: "Coupon prices by pharmacy near her ZIP." },
  { id: "singlecare", domain: "singlecare.com", name: "SingleCare", group: "coupon", url: (n) => `https://www.singlecare.com/prescription/${slugify(n)}`, note: "Often lowest at CVS and Walgreens." },
  { id: "optumperks", domain: "perks.optum.com", name: "Optum Perks", group: "coupon", url: (n) => `https://perks.optum.com/${slugify(n)}`, note: "Free coupon card." },
  { id: "wellrx", domain: "wellrx.com", name: "WellRx", group: "coupon", url: (n) => `https://www.wellrx.com/prescriptions/${slugify(n)}/`, note: "Free coupon card." },
  { id: "rxsaver", domain: "rxsaver.com", name: "RxSaver", group: "coupon", url: (n) => `https://www.rxsaver.com/drugs/${slugify(n)}`, note: "Free coupon card." },
  { id: "blink", domain: "blinkhealth.com", name: "Blink Health", group: "coupon", url: (n) => `https://www.blinkhealth.com/${slugify(n)}`, note: "Prepay online, pick up locally." },
  { id: "amazon", name: "Amazon Pharmacy", group: "pharmacy", url: (n) => siteSearch("pharmacy.amazon.com", n), note: "Prime members: RxPass covers many generics for $5/month total." },
  { id: "costco", name: "Costco Pharmacy", group: "pharmacy", url: (n) => siteSearch("costco.com", `pharmacy ${n}`), note: "Pharmacy open to non-members in most states; members get lower prices." },
  { id: "walmart", name: "Walmart Pharmacy", group: "pharmacy", url: (n) => siteSearch("walmart.com", `pharmacy ${n}`), note: "Ask about the $4 / $10 generic list." },
  { id: "costplus-site", name: "Cost Plus Drugs (site)", group: "pharmacy", url: (n) => siteSearch("costplusdrugs.com", n), note: "Use this if the live Cost Plus result is missing." },
  { id: "bcbs", name: "Her BCBS plan", group: "insurance", url: () => "https://www.bcbs.com/member-services", note: "Log in to the member site printed on her card → Pharmacy → Price a medication. That is her real copay." },
  { id: "medicare", name: "Medicare Plan Finder", group: "insurance", url: () => "https://www.medicare.gov/plan-compare/", note: "Compare Part D / Medicare Advantage plans by her exact drug list." },
  { id: "mat", name: "Medicine Assistance Tool", group: "assistance", url: () => "https://medicineassistancetool.org/", note: "Manufacturer programs for expensive brand drugs." },
  { id: "needymeds", name: "NeedyMeds", group: "assistance", url: () => "https://www.needymeds.org/", note: "Assistance programs and free clinics." },
];

export const GROUPS = {
  coupon: "Coupon sites",
  pharmacy: "Pharmacies",
  insurance: "Her insurance",
  assistance: "Help paying",
};

// One entry per site. Coupon sites name their pages after the generic when one is sold,
// and after the brand when it isn't (vibegron has no page; Gemtesa does). So when every
// price found is for a brand-name product, the brand becomes the main link. Coupon sites
// also get a "Search" link (a web search limited to that site) that finds the drug even
// if the site's page names change.
export function linksFor(drug, { brandOnly = false } = {}) {
  const generic = drug.generic;
  const brand = drug.queriedBrand || drug.brands?.[0] || null;
  const primary = brandOnly && brand ? brand : generic;
  const alt = primary === generic ? brand : generic;
  return SITES.map((s) => ({
    id: s.id,
    name: s.name,
    group: s.group,
    note: s.note,
    searchFor: primary,
    url: s.url(primary),
    brand: s.group === "coupon" ? alt : null,
    brandUrl: s.group === "coupon" && alt ? s.url(alt) : null,
    searchUrl: s.domain ? siteSearch(s.domain, primary) : null,
  }));
}
