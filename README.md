# INFINITE — Facility Assessment Snapshot Generator

A zero-backend micro-app that turns a CMS Certification Number (CCN) into a
polished, print-ready facility assessment report. It pulls public CMS data
live, merges it with manual operational inputs, and exports a clean PDF (and
Word doc) carrying the **INFINITE — Managed by MEDELITE** branding.

The UI is a single static file (`index.html`) — no build step, no keys. The only
server-side piece is a tiny serverless proxy (`/api/cms`) that exists solely to
add the CORS header CMS omits; see "CORS & the serverless proxy" below.

---

## Architecture

```
 Browser (index.html)
 ┌──────────────────────────────────────────────────────────┐
 │  1. INPUT      CCN box  +  manual operational fields        │
 │                     │                                       │
 │  2. DATA ENGINE     ▼  fetch() — CMS Provider Data Catalog  │
 │     ├─ Provider Information   (4pq5-n9py)  ratings/beds/addr │
 │     ├─ Claims Quality Measures(ijh5-nb2v)  hosp & ED rates   │
 │     └─ State & US Averages    (xcdc-v8bm)  state + national  │
 │                     │                                       │
 │  3. MODEL      one merged object  (API data + manual inputs)│
 │                     │                                       │
 │  4. RENDER     live snapshot table + metric cards           │
 │                     │                                       │
 │  5. EXPORT     jsPDF (PDF + live hyperlink)  /  docx (Word)  │
 └──────────────────────────────────────────────────────────┘
```

The datastore query endpoint is:
`https://data.cms.gov/provider-data/api/1/datastore/query/{datasetId}/0?conditions[0][property]=...&conditions[0][value]=...&conditions[0][operator]==`

Field names returned by the API are resolved through a fuzzy `pick()` helper
(exact match first, then normalized-substring match), so the app keeps working
across CMS column-name drift between monthly refreshes.

---

## Data mapping

| Report field | Source | Notes |
|---|---|---|
| Name of Facility | CMS API + manual override | Override box wins when filled |
| Location | CMS API | address + city + state |
| EMR | Manual | text |
| Census Capacity | CMS API | `number_of_certified_beds` |
| Current Census | Manual | numeric |
| Type of Patient | Manual | text |
| Previous Coverage from Medelite | Manual | Yes / No dropdown |
| Previous Provider Performance | Manual | text |
| Medical Coverage | Manual | text |
| Star Ratings (Overall / Health / Staffing / Quality) | CMS API | `overall_rating`, `health_inspection_rating`, `staffing_rating`, `qm_rating` |
| 12 Hospitalization / ED lines | CMS Claims + Averages | **bonus**, see below |

### Bonus — 12 hospitalization / ED metrics
Matched by **measure description text** (not brittle numeric codes). `STR` → short-stay,
`LT` → long-stay. Facility value uses the risk-adjusted score (falls back to observed).
National/state averages come from the State & US Averages dataset (`NATION` row + the
facility's state row). Short-stay measures render as percentages; long-stay measures
render as per-1,000-resident-day rates.

---

## Branding guardrail
"INFINITE" is hardcoded as the static platform wordmark in both the on-screen banner
and the export header. It is **never** overwritten by the API name or the manual
override — the facility name lives only in the report body under "Name of Facility."

---

## Test case
CCN **686123** → Kendall Lakes Healthcare and Rehab Center (Miami, FL).
Care Compare link produced:
`https://www.medicare.gov/care-compare/details/nursing-home/686123/view-all?state=FL`

The **Load sample · 686123** button populates the exact reference values offline, so the
full UI → preview → PDF flow can be reviewed even where a sandbox blocks the live API.

---

## CORS & the serverless proxy
The CMS Provider Data Catalog does **not** send `Access-Control-Allow-Origin`
headers, so a browser cannot call it directly — the request is blocked even
though the data is public (server-side calls work fine). To keep live lookups
working for real users while staying "static," the app ships a tiny same-origin
proxy that fetches CMS server-side and adds the CORS header:

- **Vercel:** [`api/cms.js`](api/cms.js) — auto-routed to `/api/cms`.
- **Netlify:** [`netlify/functions/cms.js`](netlify/functions/cms.js), exposed at
  `/api/cms` via [`netlify.toml`](netlify.toml).

Both validate that the proxied URL is a `data.cms.gov` address (SSRF guard).

The frontend's `cmsQuery()` tries, in order: the same-origin `/api/cms` proxy →
the CMS endpoint directly → public CORS proxies (best-effort). So it "just works"
on Vercel/Netlify, degrades gracefully elsewhere, and the **sample loader** is the
guaranteed offline demo for CCN 686123.

## Run / deploy
- **Vercel / Netlify (recommended):** connect the repo — the static site + the
  `/api/cms` function deploy together with no build command. Live lookups work
  for any CCN out of the box.
- **Local:** open `index.html` directly, or `python3 -m http.server`. The browser
  blocks the direct CMS call (no CORS), so use the **Load sample** button, or run
  a CORS-relaxed browser for live data, e.g.
  `chrome --disable-web-security --user-data-dir=/tmp/cors`.
- **GitHub Pages:** push and enable Pages — static only (no serverless function),
  so live lookups rely on the public-proxy fallback; the sample loader always works.

---

## Engineering assumptions
1. The CMS PDC datastore endpoint does **not** send CORS headers, so the browser
   cannot call it directly. The bundled same-origin serverless proxy (`/api/cms`)
   handles this on Vercel/Netlify; elsewhere the app falls back to public proxies
   and the offline sample loader. See "CORS & the serverless proxy" above.
2. Dataset IDs (`4pq5-n9py`, `ijh5-nb2v`, `xcdc-v8bm`) are stable across refreshes (CMS guarantees the ID does not change between refreshes); only the underlying data updates.
3. The "facility" hospitalization/ED value displayed is the risk-adjusted rate, matching what Care Compare surfaces; observed rate is the fallback.
4. Some sample-report average labels are mixed ("State National Avg."); the export reproduces those labels verbatim to match Medelite's expected layout.
