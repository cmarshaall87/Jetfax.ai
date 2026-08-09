# JetFax.ai — The Carfax for Aircraft

**Fly informed.** Enter a tail number and get an honest snapshot of any aircraft's safety,
maintenance, and ownership history in seconds — then book or buy it directly. No brokers.

JetFax was born out of a bad empty-leg charter experience: an unreliable operator and an aircraft
nobody could tell you anything about. Every one of those records is *public*. JetFax pulls them
together into one trustworthy report, grades the aircraft, and lets you charter or buy it directly —
cutting brokers out of the business entirely.

---

## What it does

- **One tail number, the whole story.** Type any US registration (N-number) and get a single,
  readable report: specs, registration, maintenance timeline, ownership chain, Airworthiness
  Directives, and every NTSB accident/incident record.
- **JetFax Safety Score.** A transparent 0–100 grade (A+ to F) computed from accident history,
  airworthiness compliance, maintenance currency, airframe age/utilization, and ownership
  provenance — always with the factors behind it, never a black box.
- **Book or buy direct — no brokers.** Browse discounted empty legs and hourly rates, request a
  charter, or make a direct purchase offer on any aircraft *even if it isn't listed for sale*.
- **JSON API.** Every report is available programmatically at `/api/aircraft/:tail`.
- **v2.0 — Pilot history.** Certificates, ratings, total time, and incident records for the crew
  (previewed at `/pilots`).

## Tech stack

- [Next.js 15](https://nextjs.org/) (App Router) + React 19
- TypeScript
- Tailwind CSS

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000
```

Build for production:

```bash
npm run build
npm start
```

## Try it

Sample aircraft with a range of safety profiles are built in:

| Tail | Aircraft | Notes |
|------|----------|-------|
| `N918JF` | Gulfstream G550 | Clean history, top grade |
| `N771BM` | Bombardier Challenger 350 | Low-time, single owner |
| `N447CX` | Cessna Citation XLS+ | For sale, solid record |
| `N203TL` | Embraer Phenom 300 | Prior damage + open AD — see how flags surface |

Visit `/report/N918JF` or use the search box on the home page.

## Project structure

```
src/
├── app/
│   ├── page.tsx                 # Landing page (mission, features, samples, FAQ)
│   ├── report/[tail]/page.tsx   # The JetFax report — the core "Carfax" page
│   ├── book/[tail]/page.tsx     # Direct charter request flow
│   ├── buy/[tail]/page.tsx      # Direct purchase-offer flow (works even when unlisted)
│   ├── charters/page.tsx        # Empty-leg marketplace, safety-graded
│   ├── how-it-works/page.tsx    # Data sources + scoring methodology
│   ├── pilots/page.tsx          # v2.0 pilot-history preview
│   └── api/
│       ├── aircraft/[tail]/     # GET report as JSON
│       ├── booking/             # POST charter request
│       └── offer/               # POST purchase offer
├── components/                  # UI (search, safety badge, report sections, forms)
└── lib/
    ├── types.ts                 # Domain model
    ├── data.ts                  # Data access layer (see data sources below)
    ├── safety.ts                # JetFax Safety Score engine
    └── format.ts                # Formatting helpers
```

## Data sources

The app ships with a realistic in-memory fixture set so it's fully demonstrable offline. The data
model mirrors these public sources, and `src/lib/data.ts` is structured so swapping the fixtures for
live fetchers is a drop-in change requiring no UI edits:

- **FAA Aircraft Registry** — <https://registry.faa.gov/aircraftinquiry/>
- **FAA Airworthiness Directives (DRS)** — <https://drs.faa.gov/>
- **FAA Service Difficulty Reporting System** — <https://sdrs.faa.gov/>
- **NTSB Aviation Accident Database** — <https://www.ntsb.gov/Pages/AviationQuery.aspx>

## Disclaimer

JetFax reports aggregate public safety records for diligence purposes and are not a substitute for a
pre-buy inspection or an operator's airworthiness determination.
