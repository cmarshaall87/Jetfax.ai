# CloseLayer — prototype

**The independent closing standard. Buy safer. Sell smarter. Close easier.** CloseLayer is software that coordinates the closing of high-value physical-asset transactions ($100k–$25m; initially yachts) — *one deal, one link, one closing* — between buyers, sellers, brokers, counsel and **independent contracted institutions**: escrow providers that hold funds, institutional FX providers that convert currency, and underwriters that place protection.

> **Prototype in simulation mode.** Fictional parties and data only. No real funds, payments, FX trades, insurance cover, custody or legal effect. This software is **not production-ready, regulated or certified**, and nothing in it is a confirmed partnership.

## Positioning and hard boundaries

CloseLayer is a **software provider**. It is not a bank, money transmitter, escrow agent, FX provider, insurer or custodian, and it is **fiat-only**:

| CloseLayer does | CloseLayer never does |
|---|---|
| Verification status, closing conditions, document vault, settlement schedule, shared permission-controlled status | Receive, hold or move customer funds; control custodial accounts |
| Present party authorizations to the escrow provider as evidence | Release funds, or decide anything on the escrow agent's behalf |
| Show indicative institutional FX quotes and an exposure calculator | Execute currency trades or act as FX counterparty |
| Show *indicative* protection options and a written-confirmation checklist | Underwrite, bind or sell insurance, or call a deal "insured" |
| Record the escrow provider's confirmation that its account details were verified out-of-band | Display or relay bank details / payment instructions |
| Tamper-evident (hash-chained) transaction record in Postgres | Cryptocurrency, stablecoins, wallets, private keys, blockchain |

These boundaries are enforced in code: partner interfaces (`src/integrations/types.ts`) expose no money-moving, trade-executing, binding or wallet methods; `settlement_confirmed` can only be set by the partner-ingestion path; and unit tests assert that no crypto/stablecoin/wallet provider exists. Using regulated partners does **not** by itself exempt an operator from regulation (e.g. money-transmission or yacht-broker trust-fund rules); obtain a targeted legal opinion before any live use.

### Partner candidates (mock adapters only)

| Role | Adapter (mock) | Alternative candidates (no adapter) |
|---|---|---|
| Independent escrow | PayKeeper | Ocorian, Jaffa & Co, ZEDRA |
| Institutional FX | Ebury | Moneycorp |
| Transaction protection | Marsh (structuring broker) | Beazley (underwriter) |
| Identity / KYB / screening | Sumsub | — |
| Signatures | DocuSign | — |
| Existing brokerage CRM | Vendor-neutral import mapping | — |
| SaaS billing | Stripe | — |

These are **researched candidates, not confirmed partnerships or integrations**. No vendor endpoints are implemented or assumed. Before any agreement verify licences, permitted jurisdictions, transaction limits, fiat-only processing, pricing, insurance terms (insured party / loss payee, limits, exclusions), API access and contractual liability. Any future sandbox adapter must be written from the vendor's official documentation.

## What the MVP demonstrates

- **One deal. One link. One closing.** A broker (or principal) starts a closing from five fields — asset type, price, currency, buyer email, seller email — and receives one secure invitation link per party. The other side signs in, joins in one click, and sees only *their* role, *their* next step, the numbers and a plain-language "your money stays protected" explanation. Brokers and counsel see a delivery-style closing tracker (agreement → verified → payment details → deposit → inspection → balance → approved → settled) plus the full closing room.
- **Pay at closing — nothing upfront** (proposed test prices, to validate). No subscription. A fixed software fee by deal size — $199 up to $250k, $299 to $1m, $599 to $5m, $999 to $15m, $1,999 above (same price points in EUR, GBP, CHF; other currencies invoiced) — is paid at settlement **by the independent escrow provider out of a broker's commission**, after that broker records consent. Nothing is payable if the deal does not close. The fee is a separate line in the disbursement schedule every party approves; buyer cost and seller net proceeds are unchanged. On a $100,000 boat with a 10% commission the broker keeps $9,801. Enterprise: volume pricing.
  - Enforced in the database: only a broker on the deal can consent (`authorize_closing_fee`), the fee is computed from the agreed price, must come from a commission line large enough to cover it, cannot be redirected by another broker, and users cannot write the fee columns. Consenting, changing or withdrawing invalidates earlier approvals; without consent (in a deductible currency) the closing cannot be authorized. The fee is included in the schedule fingerprint presented to the escrow provider.
  - Brokers can document their own commission lines; all other settlement lines stay with counsel.
- **Internal validation model** (`/app/economics`): profitability stress test (reproduces the review's base, downside and upside cases), a price comparison using benchmarks the team enters, and the 30-broker validation benchmarks. Internal only.

- Multi-tenant organizations, memberships (owner/admin/member/viewer) and role-based portals (principal, broker, counsel, partner, administrator).
- Asset registry with configurable modules: superyacht, aircraft, real estate, fine art, collector vehicle, commercial equipment, precious metals, jewelry — each with its own identifiers, validation and closing templates, kept separate from the core engine.
- Digital closing room: overview, milestone tracker, document vault (versioned, private, 60-second access links), verification / funding / FX / protection, settlement schedule & approvals, audit timeline.
- Conditional closing engine where **closing conditions, legal authorizations / release consents, and the partner's settlement confirmation are separate records**. Approvals are bound to an *approval epoch*; any change to conditions, settlement items, price or a legal document makes earlier approvals stale.
- Fraud controls from the product thesis: required "escrow payment details independently verified" condition; broker commissions itemized in the settlement schedule that every party approves; optional "protection confirmed in writing" condition.
- FX exposure calculator (exact minor-unit arithmetic; e.g. €25m, 10% deposit, EUR/USD 1.10→1.15 ⇒ US$1,125,000 additional unhedged cost). Illustrative only.
- Billing simulation of the plans above (no subscription). Pricing assumptions to validate, not market rates.
- Legal non-negotiables built into the design: CloseLayer never holds customer funds, cannot block funds unilaterally or indefinitely, does not adjudicate disputes, does not sell insurance, gives no guarantees, and no automated process approves disbursements — release consents are recorded by humans and acted on only by the escrow provider.

**Demo deal:** fictional €25,000,000 acquisition of *M/Y Aurelia Nova* by a Singapore family office (holding USD) from a Luxembourg seller via Monaco and French brokers; €2.5m simulated deposit confirmed by the escrow mock; buyer/seller verification records; USD→EUR institutional quote; title, class, survey and bill-of-sale documents; inspection conditions; itemized closing schedule. Two further fictional deals (aircraft, villa) exercise multi-asset and cross-tenant isolation.

## Architecture

```
src/core/            pure domain: money (BigInt minor units), state machine, approvals/epochs,
                     conditions, settlement, readiness, FX exposure, authorization policy
src/modules/assets/  asset-class modules (identifiers, attributes, templates)
src/integrations/    provider interfaces + mock adapters + registry (fails closed if not "mock")
src/server/          server-only: env, pg pool (withUser = RLS as `authenticated`), auth,
                     storage, rate limiting, services (one per capability)
src/app/             Next.js App Router UI, server actions, API routes
supabase/migrations/ schema, RLS policies, integrity triggers (the source of truth for rules)
supabase/local/      LOCAL-ONLY shim of Supabase roles/auth schema (never apply to Supabase)
scripts/             db reset/migrate/seed, fictional PDF generator
tests/unit|db|e2e    Vitest unit, Vitest DB-authorization/workflow, Playwright end-to-end
```

Security model (defence in depth):

1. **Every user query runs as the Postgres `authenticated` role with the user's JWT claims** (`withUser`), so Row-Level Security applies exactly as through Supabase PostgREST. Users can never read another organization's data without explicit membership/participation.
2. **Services re-check authorization** with the pure policy in `src/core/authz/policy.ts` before writing.
3. **Database triggers enforce invariants regardless of caller**: state-transition matrix and role gates, closing gates (conditions → `CL001`, approvals at current epoch → `CL002`, partner confirmation → `CL003`), locks after settlement, waiver rules, immutability of approvals and document versions, append-only hash-chained audit events (update/delete/truncate rejected even for the owner role).
4. Optimistic concurrency (`version`), idempotency keys (transactions, uploads), unique partner event ids (replays ignored).
5. Private storage only; files are content-sniffed (PDF/PNG/JPEG), served as attachments with `no-store` and a sandbox CSP via short-lived signed tokens that are re-checked against RLS.
6. Privileged DB access (`adminQuery`, bypasses RLS) is limited by an ESLint allow-list to auth bootstrap, partner ingestion, billing and FX quote ingestion.

## Local installation (exact steps)

Requirements: Node.js 20+ (tested with 22), npm, PostgreSQL 15 or 16 with the `pgcrypto` extension available.

```bash
git clone <this repository> && cd <repository>/closelayer
npm ci

# 1. PostgreSQL: a superuser the scripts can use to create databases
#    (Debian/Ubuntu example)
sudo pg_ctlcluster 16 main start
sudo -u postgres psql -c "alter user postgres password 'postgres';"

# 2. Environment
cp .env.example .env.local
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"   # paste into SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"   # paste into PARTNER_WEBHOOK_SECRET

# 3. Database: drop/create the LOCAL database, apply the shim + migrations, seed fictional data
npm run db:reset

# 4. Run
npm run dev            # http://localhost:3000
```

Sign in with any demo persona shown on the login page (DEMO_MODE=true). Password for all fictional personas: `CloseLayer-Demo-2026`. Useful personas: Rachel Whitfield (buyer counsel), Claire Moreau (seller counsel), Amelia Tan (buyer principal), Daniel Koh (read-only viewer), Tomas Grech (escrow officer), Oscar Lindgren (outsider organization — cannot see the yacht deal).

Other DB commands: `npm run db:migrate` (apply new migrations only), `npm run db:seed` (seed an empty, migrated database). `db:reset` refuses non-local hosts unless `ALLOW_REMOTE_RESET=true`.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Server-only Postgres URL. On Supabase use the pooled connection string for the `postgres` role (queries switch to `authenticated` per request). |
| `AUTH_MODE` | yes | `local` (bcrypt in `auth.users`, signed 8-hour httpOnly session cookie) or `supabase` (Supabase Auth via `@supabase/ssr`). |
| `SESSION_SECRET` | yes | ≥32 random chars; signs session cookies and document access tokens. |
| `STORAGE_MODE` | yes | `local` (files in `LOCAL_STORAGE_DIR`, outside `public/`) or `supabase` (private bucket). |
| `LOCAL_STORAGE_DIR` | local | Default `.local/storage`. |
| `STORAGE_BUCKET` | supabase | Private bucket name, default `transaction-documents`. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | supabase | Public Supabase project settings. |
| `SUPABASE_SERVICE_ROLE_KEY` | supabase storage | **Server-only.** Never prefix with `NEXT_PUBLIC_`. Used only for private storage operations. |
| `INTEGRATIONS_MODE` | yes | Must be `mock`; anything else fails closed. |
| `PARTNER_WEBHOOK_SECRET` | yes | ≥32 chars; HMAC secret for the simulated partner webhook. |
| `DEMO_MODE` | no | `true` shows fictional personas on the sign-in page. Disable outside demos. |

## Tests and checks

```bash
npm run typecheck                       # tsc --noEmit (strict)
npm run lint                            # eslint, zero warnings allowed
npm test                                # unit: money, engine, policy, modules, adapters, FX exposure, fiat-only guarantees
npm run test:db                         # DB authorization & workflow tests (drops/recreates closelayer_test)
npm run build && npm run test:e2e       # Playwright against the production build (drops/recreates closelayer_e2e)
```

The DB suite covers: cross-tenant reads/writes/inserts across every tenant table, existence-oracle avoidance (404 not 403), owner-only documents, viewer read-only, forged partner records, append-only audit and hash-chain verification, missing closing conditions, evidence-/partner-gated conditions, waiver rules, duplicate events (transaction creation, upload, partner webhook replay, repeated confirmations/approvals), optimistic-concurrency conflicts including a real race, stale approvals after a settlement change, stale-epoch disbursement events, payment-details verification, locks after settlement, and a full lifecycle from due diligence to closed. The tests use `postgres://postgres:postgres@localhost:5432/closelayer_test` / `_e2e` by default (override `DATABASE_URL` / `E2E_DATABASE_URL`).

## Deployment (private, Supabase + Vercel)

1. **Supabase project.** Apply only `supabase/migrations/*` — **never** `supabase/local/00_supabase_shim.sql` — e.g. `supabase link --project-ref <ref> && supabase db push`, or run the files in order in the SQL editor. Migrations assume Supabase's `extensions` schema with `pgcrypto`.
2. **Storage.** Create a **private** bucket named as `STORAGE_BUCKET` (no public access, no public policies). Access goes through 60-second signed URLs issued server-side after an RLS check.
3. **Auth.** Set `AUTH_MODE=supabase`; configure email auth and redirect URLs in Supabase. The `auth.users` trigger creates the `public.users` profile.
4. **Seed (optional, demo environments only).** With `DATABASE_URL` and storage variables pointing at the project: `STORAGE_MODE=supabase npm run db:seed`. Never seed production tenants.
5. **Vercel.** Import the repository with root directory `closelayer`, set the environment variables above (service-role key and secrets as encrypted server-side variables), deploy. Restrict access (Vercel deployment protection / SSO) for private demos.

## Remaining security limitations (not exhaustive)

- **Not production-ready, regulated, certified or audited.** No penetration test, threat model sign-off, SOC 2 / ISO 27001 controls, DPIA or regulatory opinion exists.
- **Rate limiting is in-memory per server instance** (sliding window). On serverless/multi-instance hosting it is not shared; use a shared store (e.g. Redis/Upstash) or edge WAF. The client IP is taken from `x-forwarded-for`, which is only trustworthy behind a proxy that sets it (e.g. Vercel).
- **Local auth mode has no server-side session revocation**: a signed cookie stays valid until expiry (8h) after password change or sign-out on another device. No MFA, no password reset, no account lockout beyond rate limiting. Use Supabase Auth with MFA for anything beyond demos.
- **Privileged paths bypass RLS** (`adminQuery`): auth bootstrap, partner ingestion, billing and FX quote recording. They authorize first, but a bug there is not backstopped by RLS.
- **The partner webhook is simulated** (HMAC + 5-minute timestamp window, only the mock provider). Real providers need their documented verification schemes, secret rotation and IP allow-listing.
- **Audit hash chain uses a global advisory lock**, serializing audit writes; it is tamper-*evident* against application-level changes, not against a database superuser who can disable triggers. Anchor chain heads externally (e.g. WORM storage) for stronger guarantees.
- **Storage/DB consistency:** an upload that succeeds in storage but fails to commit leaves an orphan private object (not exposed, but not cleaned up). No malware scanning beyond magic-byte sniffing.
- **Document access links** are bearer tokens for 60 seconds (also checked against the session and RLS in local mode); Supabase signed URLs are not session-bound.
- **No encryption at the application layer** beyond the platform's at-rest encryption; no field-level encryption of PII; no data-retention or deletion workflows.
- **Simulated partners always succeed** (identity verified, funds confirmed, disbursement confirmed). Real-world failure, partial funding, refunds, disputes and partner downtime are not modelled.
- **Seeded approval epoch is high** ("Terms v34") because the seed exercises the real triggers; this is expected.
- **Invitation links are bearer links plus an email match.** The token (32 random bytes) is stored only as a SHA-256 hash, expires after 14 days, is single-use and revocable, and acceptance requires signing in with the invited email address. CloseLayer does not send email (the broker copies the link), and in local auth mode email addresses are not verified, so a person who registers the invited address and obtains the link can accept it. Use Supabase Auth with email verification (and MFA) before real use.
- **Fee deducted from commission needs legal review before live use.** It is structured as a fixed software fee (not a share of commission), consented to by the broker and disclosed to every party, but rules on paying any part of a commission to an unlicensed party, broker trust-account handling (e.g. Florida yacht-broker rules) and, for real estate, settlement-service rules (e.g. RESPA §8 for US residential) may still apply. The escrow provider must contractually agree to pay CloseLayer's fee as a disbursement; no such agreement exists.
- **Marketing claims:** do not advertise the platform as "the most secure" or similar superlatives without independent substantiation (penetration test, certification). The landing page states concrete controls instead.
- Email delivery of invitations, notifications, e-signature execution, CRM connectors and live FX/insurance quotes are not implemented.

## Licence

Proprietary prototype. All names of people and organizations in the seed data are fictional; third-party vendor names identify candidate integration categories only.
