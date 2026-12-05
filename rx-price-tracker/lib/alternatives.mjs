// "Cheaper options to ask about": other drugs in the same class (WHO ATC level 4, via
// NIH RxClass — e.g. vibegron sits in G04BD with mirabegron and oxybutynin) that Cost
// Plus sells, cheapest first. A doctor decides whether one would suit her; the page
// says so. Only single-ingredient drugs are looked up.

import { RXNAV } from "./rxnorm.mjs";
import { matchCostPlus } from "./costplus.mjs";

const MAX = 10;

export async function sameClassOptions(drug, catalog, { fetchJson }) {
  if (drug.ingredients.length !== 1 || !drug.ingredientRxcuis?.[0]) return null;
  const me = drug.ingredients[0].toLowerCase();

  const classes = await fetchJson(`${RXNAV}/rxclass/class/byRxcui.json?rxcui=${drug.ingredientRxcuis[0]}&relaSource=ATC`);
  // The class this drug is in on its own, not a combination class it also appears in.
  const own = (classes?.rxclassDrugInfoList?.rxclassDrugInfo ?? []).find((x) => x.minConcept?.name?.toLowerCase() === me);
  if (!own) return null;
  const { classId, className } = own.rxclassMinConceptItem;

  const members = await fetchJson(`${RXNAV}/rxclass/classMembers.json?classId=${encodeURIComponent(classId)}&relaSource=ATC&ttys=IN`);
  const names = [...new Set((members?.drugMemberGroup?.drugMember ?? []).map((m) => m.minConcept.name))].filter((n) => n.toLowerCase() !== me);

  const items = names
    .map((name) => {
      const offers = matchCostPlus(catalog, { ingredients: [name], brands: [] });
      if (offers.length === 0) return null;
      const cheapest = offers.reduce((a, b) => (b.perUnit < a.perUnit ? b : a));
      return {
        name,
        generic: offers.some((o) => o.brandOrGeneric === "Generic"),
        perUnit: cheapest.perUnit,
        fixedFees: cheapest.fixedFees,
        product: cheapest.description,
        url: cheapest.url,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.perUnit - b.perUnit)
    .slice(0, MAX);

  return { classId, className, items, checked: names.length };
}
