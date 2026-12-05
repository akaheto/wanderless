# Medication price check

Search a medication by **brand or generic name** and compare what it costs. It works in
two ways:

| | Live app (this folder) | Snapshot page |
|---|---|---|
| Prices | Fetched when you search | Collected the day it was built |
| Drugs | Any drug RxNorm knows | 52 common ones (any name still gets site links) |
| Runs on | Your computer (`npm start`) | Any browser or phone, no install |

Both have the same search box, the same links to coupon sites, and the same "Prices you
found" log.

## Run the live app

Needs [Node.js](https://nodejs.org) 18.17 or newer. Nothing to install.

```bash
cd rx-price-tracker
npm start          # then open http://localhost:5178
```

Type a name such as `Lipitor 20 mg`, `metformin`, `Toprol XL` or `Eliquis`, choose how many
pills (30 / 60 / 90), and press **Check prices**. Misspellings are usually corrected.

## Run it in the cloud (Vercel, password-protected)

Live at **https://medication-price-check.vercel.app** (Vercel project
`medication-price-check`). It shows a one-field sign-in page; the right password keeps that
browser signed in for 30 days. **Sign out on this device** is at the bottom of the page.

- The password is the `APP_PASSWORD` environment variable. Changing it signs every device
  out. To change it: Vercel →
  `medication-price-check` → Settings → Environment Variables → `APP_PASSWORD` → Edit →
  Save, then Deployments → the latest one → ⋯ → **Redeploy**. A new value only takes
  effect after a redeploy.
- If `APP_PASSWORD` is ever missing, the site shows nothing but a "locked" message. It
  never runs open.
- After 10 wrong passwords from one address, sign-in pauses for 15 minutes.
- Every address, including the page's own files, goes through the password check
  (`vercel.json` sends all requests to `api/app.mjs`).
- Vercel's own "Password Protection" setting is a paid add-on and isn't used.

To deploy a new version: update the files and redeploy the project (Vercel CLI from this
folder: `vercel deploy --prod`).

## Where prices come from

| Source | What it is | How it's used |
|---|---|---|
| [NIH RxNorm](https://lhncbc.nlm.nih.gov/RxNav/APIs/RxNormAPIs.html) | The US standard drug-name database | Turns a brand into its generic (and back), lists strengths |
| [Mark Cuban Cost Plus Drugs](https://www.costplusdrugs.com) | Mail-order pharmacy with a public price list | Real prices: per-pill price × pills **+ $5 pharmacy fee + $5.25 shipping** (shipping is per order; fees as published in 2026, confirm at checkout) |
| [Medicaid NADAC](https://data.medicaid.gov) | What pharmacies on average *pay* for a drug, updated weekly | A yardstick, not a price you can pay. A cash price close to it is a good deal. |

If a source is down, the page says which one and why at the bottom. Results from the
other sources still show.

## The sites that don't allow automated lookups — how to check them yourself

GoodRx, SingleCare, Optum Perks, WellRx, RxSaver, Blink Health, Amazon, Costco and Walmart
don't allow scraping, and most show prices by ZIP code and pharmacy. The page gives a
one-click link for each one, using the drug's generic name and, for coupon sites, its brand
name too. Then:

1. Open a site's link. If it lands on a "not found" or home page, type the generic name
   shown on the button into that site's search box.
2. Pick the **same form and strength** (e.g. *atorvastatin, tablet, 20 mg*) and the **same
   quantity** as on the page. Prices for 30 and 90 pills differ a lot.
3. Enter her **ZIP code**. Note the cheapest pharmacy that is convenient for her.
4. Back on the page, press **Log a price** on that site's card, then fill in the pharmacy
   (e.g. "GoodRx – Walgreens"), pill count and price. It joins the ranked list. A price
   for a different quantity is scaled per pill.
5. To use a coupon, show the coupon on the phone (or print it) at the pharmacy counter,
   **instead of** her insurance card.

Quick tips per site:

- **GoodRx / SingleCare / Optum Perks / WellRx / RxSaver**: free; no account needed to see
  prices. They often differ by $10+ for the same pharmacy, so check two or three.
- **Amazon Pharmacy**: prices show after sign-in. Prime members can get RxPass (many
  generics for one monthly fee). Check whether her state is included.
- **Costco**: the pharmacy is open to non-members in most states. Call the pharmacy, or use
  the drug-price lookup on costco.com.
- **Walmart**: ask the pharmacist for the cash price and whether the drug is on the $4 /
  $10 generic list.
- **Her BCBS plan**: log in at the website printed on her card → Pharmacy → price a
  medication. That shows her actual copay.

Logged prices are saved in that browser only. To use them on another phone, press
**Make a share link** under "Prices you found" and send the link (text or email). Opening
it on the other phone (after signing in) offers to add the prices. The prices travel
inside the link itself and are never stored on the server. On the snapshot page, paste
the link into **Got a link from the other phone?** instead. **Copy summary** makes a
short text of the best options for her.

### Cheaper options to ask her doctor about

When other drugs in the same class (WHO ATC class, from NIH RxClass) cost less per pill
at Cost Plus than the cheapest version of her drug, the page lists them. For example,
Gemtesa lists generic oxybutynin, solifenacin and mirabegron. They are not substitutes:
doses and how they work differ, so only her doctor can say whether one fits.

## Medicare Part B + BCBS: read this before paying cash

- **Part B covers almost no pills.** It covers drugs given in a doctor's office (shots,
  infusions) and a short list of others. Everyday prescriptions are **Part D**.
- Check which kind of BCBS plan she has:
  - **Medicare Supplement (Medigap, e.g. Plan G)**: no drug coverage. Cash and coupon
    prices are what she pays unless she adds a Part D plan.
  - **Medicare Advantage with drugs (MAPD)** or a **BCBS Part D plan**: she has drug
    coverage, so compare her copay with the cash price.
  - If the card shows **Rx BIN / PCN** numbers, it includes drug coverage.
- She can pay a coupon price instead of using Part D if it's cheaper. But cash purchases
  don't count toward her Part D deductible or the yearly out-of-pocket cap ($2,100 in 2026).
- Manufacturer copay cards can't be used with Medicare. **Extra Help**
  (ssa.gov/extrahelp) can cut Part D costs on a limited income.
- Open enrollment is **Oct 15 – Dec 7**. Use the
  [Medicare Plan Finder](https://www.medicare.gov/plan-compare/) with her exact drug list.

This is a shopping aid, not medical advice. Don't switch, split or stop a medication
without her doctor or pharmacist.

## Rebuild the snapshot page

```bash
npm run snapshot                      # default list of 52 common medications
node scripts/build-snapshot.mjs Lipitor Eliquis metformin   # or your own list
```

This writes `dist/medication-prices-snapshot.html`, a single file that opens in any
browser. Rebuild it every month or so, because prices change weekly.

## Development

```bash
npm test     # 36 tests, no network needed (recorded API responses)
```

```
server.mjs            local web server (uses lib/app.mjs)
api/app.mjs           Vercel function (uses lib/app.mjs)
lib/app.mjs           request handler, sign-in page and 30-day session cookie
lib/rxnorm.mjs        brand ↔ generic, spelling, strengths
lib/costplus.mjs      Cost Plus catalog (cached 1 h) and matching
lib/nadac.mjs         latest weekly NADAC file, filtered by name
lib/strength.mjs      "10 MG" / "10mg" / "10-20 MG" → one comparable key
lib/alternatives.mjs  same-class drugs that Cost Plus sells (NIH RxClass)
lib/search.mjs        runs all sources, reports each one's success or error
public/index.html     the page (live and snapshot)
public/sites.js       links for the coupon sites and pharmacies
public/login.html     the sign-in page
scripts/build-snapshot.mjs
```

Known limits: the Cost Plus endpoint says it's deprecated in favour of a newer API
(api.costplusdrugs.com). When it stops answering, the page shows an error for that source.
Coupon-site link formats are best guesses and may change. Use the site's search box if a
link misses.
