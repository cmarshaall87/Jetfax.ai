// =====================================================================
// CloseLayer demo seed — FICTIONAL DATA ONLY.
// Every organization, person, vessel, identifier and amount below is
// invented. All financial records are simulations (is_simulation = true).
// =====================================================================
import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { makeDemoPdf } from "./pdf.mjs";

export const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "CloseLayer-Demo-2026";

const id = (prefix, n) => `${prefix}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const ORGS = {
  buyer:         { id: id("a", 1), name: "Meridian Straits Family Office", slug: "meridian-straits", kind: "family_office", jurisdiction: "Singapore" },
  seller:        { id: id("a", 2), name: "Valdane Marine Holdings S.à r.l.", slug: "valdane-marine", kind: "seller_entity", jurisdiction: "Luxembourg" },
  buyerBroker:   { id: id("a", 3), name: "Aster & Keel Yacht Brokerage", slug: "aster-keel", kind: "brokerage", jurisdiction: "Monaco" },
  sellerBroker:  { id: id("a", 4), name: "Northmoor Yachting SAS", slug: "northmoor-yachting", kind: "brokerage", jurisdiction: "France" },
  buyerCounsel:  { id: id("a", 5), name: "Tan Whitfield LLP", slug: "tan-whitfield", kind: "law_firm", jurisdiction: "Singapore" },
  sellerCounsel: { id: id("a", 6), name: "Moreau Albrecht Avocats", slug: "moreau-albrecht", kind: "law_firm", jurisdiction: "France" },
  escrow:        { id: id("a", 7), name: "Harbourline Escrow Trust", slug: "harbourline-escrow", kind: "escrow_partner", jurisdiction: "Malta" },
  outsider:      { id: id("a", 8), name: "Corvid Ridge Capital", slug: "corvid-ridge", kind: "family_office", jurisdiction: "Switzerland" },
};

export const USERS = {
  buyer:         { id: id("b", 1), email: "amelia.tan@meridian-straits.example", name: "Amelia Tan", org: "buyer", role: "owner", title: "Principal" },
  buyerViewer:   { id: id("b", 2), email: "daniel.koh@meridian-straits.example", name: "Daniel Koh", org: "buyer", role: "viewer", title: "Analyst (read-only)" },
  seller:        { id: id("b", 3), email: "henrik.valdane@valdane-marine.example", name: "Henrik Valdane", org: "seller", role: "owner", title: "Managing Director" },
  buyerBroker:   { id: id("b", 4), email: "sofia.marchetti@aster-keel.example", name: "Sofia Marchetti", org: "buyerBroker", role: "owner", title: "Senior Broker" },
  sellerBroker:  { id: id("b", 5), email: "julien.arnaud@northmoor.example", name: "Julien Arnaud", org: "sellerBroker", role: "owner", title: "Central Agent" },
  buyerCounsel:  { id: id("b", 6), email: "rachel.whitfield@tan-whitfield.example", name: "Rachel Whitfield", org: "buyerCounsel", role: "owner", title: "Partner, Maritime" },
  sellerCounsel: { id: id("b", 7), email: "claire.moreau@moreau-albrecht.example", name: "Claire Moreau", org: "sellerCounsel", role: "owner", title: "Avocate Associée" },
  escrow:        { id: id("b", 8), email: "tomas.grech@harbourline.example", name: "Tomas Grech", org: "escrow", role: "owner", title: "Escrow Officer" },
  outsider:      { id: id("b", 9), email: "oscar.lindgren@corvid-ridge.example", name: "Oscar Lindgren", org: "outsider", role: "owner", title: "Investment Director" },
};

export const IDS = {
  yacht: id("c", 1), jet: id("c", 2), villa: id("c", 3),
  tx: id("d", 1), txJet: id("d", 2), txVilla: id("d", 3),
};

const EUR = (major) => Math.round(major * 100);

async function asUser(client, userId) {
  const claims = userId ? JSON.stringify({ sub: userId, role: "authenticated" }) : "";
  await client.query("select set_config('request.jwt.claims', $1, false), set_config('request.jwt.claim.sub', $2, false)", [claims, userId ?? ""]);
}

async function createAuthUser(client, u) {
  const cols = (await client.query(
    "select column_name from information_schema.columns where table_schema='auth' and table_name='users'")).rows.map((r) => r.column_name);
  const values = {
    id: u.id, email: u.email,
    raw_user_meta_data: JSON.stringify({ full_name: u.name }),
    raw_app_meta_data: JSON.stringify({ provider: "email", providers: ["email"] }),
    aud: "authenticated", role: "authenticated",
  };
  // Extra columns required by hosted Supabase Auth (GoTrue) when present.
  for (const c of ["confirmation_token", "recovery_token", "email_change_token_new", "email_change"]) if (cols.includes(c)) values[c] = "";
  if (cols.includes("instance_id")) values.instance_id = "00000000-0000-0000-0000-000000000000";
  const names = Object.keys(values);
  const params = names.map((_, i) => `$${i + 1}`);
  names.push("encrypted_password"); params.push(`extensions.crypt($${names.length}, extensions.gen_salt('bf', 10))`);
  names.push("email_confirmed_at"); params.push("now()");
  await client.query(
    `insert into auth.users (${names.join(",")}) values (${params.join(",")}) on conflict (id) do nothing`,
    [...Object.values(values), DEMO_PASSWORD]);
  const hasIdentities = (await client.query("select to_regclass('auth.identities') is not null as ok")).rows[0].ok;
  if (hasIdentities) {
    await client.query(
      `insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values (gen_random_uuid(), $1::text, $1::uuid, $2::jsonb, 'email', now(), now(), now()) on conflict do nothing`,
      [u.id, JSON.stringify({ sub: u.id, email: u.email, email_verified: true })]);
  }
}

export async function seed(client, { storage }) {
  await asUser(client, null);

  // ---- identities, organizations, memberships, subscriptions ----------
  for (const u of Object.values(USERS)) await createAuthUser(client, u);
  for (const o of Object.values(ORGS)) {
    await client.query(
      "insert into public.organizations (id, name, slug, kind, jurisdiction, is_fictional) values ($1,$2,$3,$4,$5,true)",
      [o.id, o.name, o.slug, o.kind, o.jurisdiction]);
  }
  for (const u of Object.values(USERS)) {
    await client.query("insert into public.memberships (organization_id, user_id, role, title) values ($1,$2,$3,$4)",
      [ORGS[u.org].id, u.id, u.role, u.title]);
  }
  const plans = { buyer: "enterprise", seller: "starter", buyerBroker: "starter", sellerBroker: "starter",
    buyerCounsel: "starter", sellerCounsel: "starter", escrow: "enterprise", outsider: "starter" };
  // Software pricing (USD, proposed): Independent $0/month (pay per closing), Professional $99/month, Enterprise custom.
  const pricing = { starter: [0, "month", 5], enterprise: [0, "year", 250] };
  for (const [k, o] of Object.entries(ORGS)) {
    const plan = plans[k];
    await client.query(
      `insert into public.subscriptions (organization_id, plan, status, seats, billing_interval, amount_minor, currency, provider, provider_customer_ref, current_period_end)
       values ($1,$2,$3,$4,$5,$6,'USD','stripe_mock',$7, now() + case when $5 = 'month' then interval '21 days' else interval '210 days' end)`,
      [o.id, plan, plan === "starter" ? "trialing" : "active", pricing[plan][2], pricing[plan][1], pricing[plan][0], `cus_sim_${o.slug.replace(/-/g, "_")}`]);
  }

  // ---- assets -----------------------------------------------------------
  await asUser(client, USERS.sellerBroker.id);
  await client.query(
    `insert into public.assets (id, owner_org_id, asset_class, name, jurisdiction, identifiers, attributes, created_by)
     values ($1,$2,'yacht','M/Y Aurelia Nova','Cayman Islands (flag)',$3,$4,$5)`,
    [IDS.yacht, ORGS.seller.id,
      JSON.stringify({ imo_number: "9900019", hull_identification: "BWW-62-0419-FICT", official_number: "CYM-SIM-774102", call_sign: "ZG-SIM9" }),
      JSON.stringify({ length_overall_m: "62.4", builder: "Brightwater Werft (fictional)", year_built: 2019, gross_tonnage: 1180,
        flag: "Cayman Islands", hull_material: "Steel / aluminium superstructure", guests: 12, crew: 17,
        classification_status: "In class (simulated)", commercial_use: false }),
      USERS.sellerBroker.id]);
  await asUser(client, USERS.outsider.id);
  await client.query(
    `insert into public.assets (id, owner_org_id, asset_class, name, jurisdiction, identifiers, attributes, created_by)
     values ($1,$2,'aircraft','Altair LR-7 long-range business jet','Switzerland',$3,$4,$5)`,
    [IDS.jet, ORGS.outsider.id,
      JSON.stringify({ registration_mark: "HB-SIM7", manufacturer_serial_number: "ALT-LR7-0042-FICT" }),
      JSON.stringify({ manufacturer: "Altair Aerospace (fictional)", model: "LR-7", year_of_manufacture: 2021,
        airframe_hours: 1840, engine_program: "Enrolled (simulated)", seats: 14 }),
      USERS.outsider.id]);
  await asUser(client, USERS.buyer.id);
  await client.query(
    `insert into public.assets (id, owner_org_id, asset_class, name, jurisdiction, identifiers, attributes, created_by)
     values ($1,$2,'real_estate','Villa Solenne','France',$3,$4,$5)`,
    [IDS.villa, ORGS.buyer.id,
      JSON.stringify({ cadastral_reference: "SIM-06-0000-AB-0123", land_registry_volume: "SIM-VOL-88" }),
      JSON.stringify({ property_type: "Residential villa", land_area_sqm: 4200, built_area_sqm: 910, bedrooms: 7, tenure: "Freehold" }),
      USERS.buyer.id]);

  // ---- the €25M superyacht acquisition ---------------------------------
  await asUser(client, USERS.buyerBroker.id);
  await client.query(
    `insert into public.transactions (id, reference, title, asset_id, asset_class, template_key, created_by_org_id, created_by,
       currency, price_minor, deposit_minor, target_closing_date)
     values ($1,'CL-2026-AUR1','Acquisition of M/Y Aurelia Nova',$2,'yacht','yacht.brokered_sale',$3,$4,'EUR',$5,$6,'2027-02-26')`,
    [IDS.tx, IDS.yacht, ORGS.buyerBroker.id, USERS.buyerBroker.id, EUR(25_000_000), EUR(2_500_000)]);

  const roles = [["buyer", "buyer"], ["seller", "seller"], ["buyerBroker", "buyer_broker"], ["sellerBroker", "seller_broker"],
    ["buyerCounsel", "buyer_counsel"], ["sellerCounsel", "seller_counsel"], ["escrow", "escrow_agent"]];
  for (const [k, role] of roles) {
    await client.query(
      "insert into public.transaction_participants (transaction_id, organization_id, party_role, lead_user_id, added_by) values ($1,$2,$3,$4,$5)",
      [IDS.tx, ORGS[k].id, role, USERS[k].id, USERS.buyerBroker.id]);
  }

  // partner-sourced verification records (written by the integration service)
  await asUser(client, null);
  const verif = {};
  const addVerification = async (key, subject, kind, provider, status, summary, extra = {}) => {
    const r = await client.query(
      `insert into public.verification_records (transaction_id, subject_org_id, kind, provider, status, provider_reference, summary,
         amount_minor, currency, verified_at, expires_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9, case when $5 = 'verified' then now() - interval '6 days' end, $10) returning id`,
      [IDS.tx, ORGS[subject].id, kind, provider, status, `SIM-${provider.toUpperCase()}-${key.toUpperCase()}`, summary,
        extra.amount ?? null, extra.currency ?? null, extra.expires ?? "2027-09-30T00:00:00Z"]);
    verif[key] = r.rows[0].id;
  };
  await addVerification("kyb_buyer", "buyer", "kyb", "sumsub_mock", "verified",
    "Corporate structure, UBOs and source of wealth reviewed (simulated result).");
  await addVerification("kyb_seller", "seller", "kyb", "sumsub_mock", "verified",
    "Seller entity, directors and UBO declaration reviewed (simulated result).");
  await addVerification("pof_buyer", "buyer", "proof_of_funds", "institutional_pof_mock", "verified",
    "Partner institution confirms available funds ≥ purchase price (simulated letter).",
    { amount: EUR(26_000_000), currency: "EUR", expires: "2027-03-31T00:00:00Z" });
  await addVerification("sanctions", "buyer", "sanctions_screening", "sumsub_mock", "verified",
    "All transaction parties screened against consolidated lists: no matches (simulated).");
  await addVerification("payment_details", "buyer", "payment_details", "paykeeper_mock", "verified",
    "Escrow provider confirmed its receiving-account details to the buyer by authenticated call-back (simulated). CloseLayer never displays or relays bank details.",
    { expires: "2027-03-31T00:00:00Z" });
  await addVerification("title_search", "seller", "title_search", "registry_search_mock", "in_review",
    "Registry search requested; one registered mortgage disclosed pending discharge (simulated).");
  await addVerification("kyb_escrow", "escrow", "kyb", "sumsub_mock", "pending", "Annual partner re-verification scheduled (simulated).");

  // simulated deposit confirmation from the escrow partner
  await client.query(
    `insert into public.integration_events (provider, provider_event_id, event_type, transaction_id, payload)
     values ('paykeeper_mock','evt_sim_deposit_0001','funding.confirmed',$1,$2)`,
    [IDS.tx, JSON.stringify({ kind: "deposit", amount_minor: EUR(2_500_000), currency: "EUR", simulated: true })]);
  await client.query(
    `insert into public.funding_confirmations (transaction_id, provider, kind, status, amount_minor, currency, provider_reference, provider_event_id, confirmed_at)
     values ($1,'paykeeper_mock','deposit','confirmed',$2,'EUR','PK-SIM-DEP-AUR1','evt_sim_deposit_0001', now() - interval '3 days')`,
    [IDS.tx, EUR(2_500_000)]);

  // ---- documents (files go to private storage) -------------------------
  const docs = {};
  const addDocument = async (key, ownerKey, uploaderKey, category, title, versions, visibility = "all_parties") => {
    await asUser(client, USERS[uploaderKey].id);
    const r = await client.query(
      `insert into public.documents (transaction_id, owner_org_id, category, title, visibility, created_by)
       values ($1,$2,$3,$4,$5,$6) returning id`,
      [IDS.tx, ORGS[ownerKey].id, category, title, visibility, USERS[uploaderKey].id]);
    const docId = r.rows[0].id;
    docs[key] = docId;
    for (const [i, lines] of versions.entries()) {
      const bytes = makeDemoPdf(`${title}${versions.length > 1 ? ` (v${i + 1})` : ""}`, lines);
      const storagePath = `tx/${IDS.tx}/${docId}/${randomUUID()}.pdf`;
      await storage.put(storagePath, bytes, "application/pdf");
      await client.query(
        `insert into public.document_versions (document_id, transaction_id, version, storage_path, file_name, mime_type, size_bytes, sha256, uploaded_by)
         values ($1,$2,0,$3,$4,'application/pdf',$5,$6,$7)`,
        [docId, IDS.tx, storagePath, `${key.replace(/_/g, "-")}-v${i + 1}.pdf`, bytes.length,
          createHash("sha256").update(bytes).digest("hex"), USERS[uploaderKey].id]);
    }
  };
  await addDocument("registry_certificate", "sellerCounsel", "sellerCounsel", "registry", "Certificate of Registry — M/Y Aurelia Nova", [[
    "Vessel: M/Y Aurelia Nova (fictional)", "Flag: Cayman Islands (illustrative only)", "Official number: CYM-SIM-774102",
    "Registered owner: Valdane Marine Holdings S.a r.l. (fictional)", "Registered mortgage: 1 (to be discharged at closing)"]]);
  await addDocument("title_chain", "sellerCounsel", "sellerCounsel", "title", "Builder's certificate and chain of title", [[
    "Builder: Brightwater Werft (fictional), delivered 2019", "First registered owner: Valdane Marine Holdings S.a r.l.",
    "No transfers since delivery (simulated record)"]]);
  await addDocument("moa", "buyerCounsel", "buyerCounsel", "purchase_agreement", "Memorandum of Agreement", [
    ["Purchase price: EUR 25,000,000", "Deposit: 10% (EUR 2,500,000) to escrow partner", "Draft 1 for negotiation"],
    ["Purchase price: EUR 25,000,000", "Deposit: 10% (EUR 2,500,000) to escrow partner", "Executed version (simulated signatures)",
      "Conditions: sea trial, out-of-water survey, clear title, class confirmation"]]);
  await addDocument("sea_trial", "buyerBroker", "buyerBroker", "inspection_report", "Sea trial report", [[
    "Sea trial conducted off Antibes (illustrative)", "Max speed attained: 16.2 kn", "Result: accepted by buyer"]]);
  await addDocument("class_certificate", "sellerBroker", "sellerBroker", "classification", "Classification status confirmation", [[
    "Class status: in class, no outstanding recommendations (simulated)", "Next special survey: 2029"]]);
  await addDocument("pof_letter", "buyer", "buyer", "proof_of_funds", "Proof of funds letter (partner institution)", [[
    "Partner institution (simulated) confirms funds available", "Amount: not less than EUR 26,000,000 equivalent",
    "This letter is fictional and has no legal effect"]], "owner_only");

  await asUser(client, USERS.buyerCounsel.id);
  await client.query("update public.documents set review_status = 'accepted' where id = any($1)",
    [[docs.registry_certificate, docs.moa, docs.class_certificate, docs.sea_trial]]);
  await client.query("update public.documents set review_status = 'under_review' where id = $1", [docs.title_chain]);

  // ---- closing conditions (from the yacht template) --------------------
  const conditions = [
    ["buyer.kyb", "Buyer KYB / UBO verification", "verification", "buyer_counsel", { verification: verif.kyb_buyer, vkind: "kyb", vsubject: "buyer" }],
    ["seller.kyb", "Seller KYB / UBO verification", "verification", "seller_counsel", { verification: verif.kyb_seller, vkind: "kyb", vsubject: "seller" }],
    ["buyer.proof_of_funds", "Proof of funds confirmed by partner institution", "verification", "buyer_broker", { verification: verif.pof_buyer, vkind: "proof_of_funds", vsubject: "buyer" }],
    ["parties.sanctions", "Sanctions & PEP screening — all parties", "verification", "buyer_counsel", { verification: verif.sanctions, vkind: "sanctions_screening", vsubject: "buyer" }],
    ["funding.payment_details", "Escrow payment details independently verified", "verification", "buyer_counsel", { verification: verif.payment_details, vkind: "payment_details", vsubject: "buyer" }],
    ["funding.deposit", "10% deposit confirmed by escrow partner", "funding", "escrow_agent", { funding: "deposit" }],
    ["inspection.sea_trial", "Sea trial completed and accepted", "inspection", "buyer_broker", { evidence: docs.sea_trial }],
    ["inspection.condition_survey", "Out-of-water condition survey accepted", "inspection", "buyer", { evidence: null }],
    ["title.clear_title", "Title search: no undisclosed encumbrances", "documentation", "buyer_counsel", { verification: verif.title_search, vkind: "title_search", vsubject: "seller", evidence: null }],
    ["title.mortgage_discharge", "Discharge of existing registered mortgage", "legal", "seller_counsel", { evidence: null }],
    ["class.in_class", "Classification status confirmed in class", "documentation", "seller_broker", { evidence: docs.class_certificate }],
    ["legal.bill_of_sale", "Bill of sale executed and held in escrow", "legal", "seller_counsel", { evidence: null }],
    ["delivery.protocol", "Protocol of delivery and acceptance agreed", "legal", "buyer_counsel", {}],
    ["funding.balance", "Balance funds confirmed by escrow partner", "funding", "escrow_agent", { funding: "balance" }],
    ["regulatory.flag_registration", "New flag registration application filed", "regulatory", "buyer_counsel", { optional: true }],
  ];
  const descriptions = {
    "buyer.kyb": "Know-your-business review of the buyer entity and beneficial owners by the identity partner.",
    "seller.kyb": "Know-your-business review of the selling entity, directors and beneficial owners.",
    "buyer.proof_of_funds": "Partner institution confirms that the buyer holds funds sufficient for the purchase price.",
    "parties.sanctions": "Screening of every transaction party against consolidated sanctions and PEP lists.",
    "funding.payment_details": "Buyer confirmed the escrow provider's receiving details directly with the escrow provider through an authenticated channel. Bank details never pass through CloseLayer, so they cannot be altered in transit.",
    "funding.deposit": "Escrow partner confirms receipt of the 10% deposit into its own client account.",
    "inspection.sea_trial": "Sea trial undertaken per the agreement; buyer's acceptance recorded with the trial report.",
    "inspection.condition_survey": "Out-of-water survey by an independent surveyor; report accepted by the buyer.",
    "title.clear_title": "Registry search confirms no encumbrances other than the disclosed mortgage.",
    "title.mortgage_discharge": "Lender's deed of discharge held for release at closing.",
    "class.in_class": "Classification society confirms the vessel is in class with no outstanding recommendations.",
    "legal.bill_of_sale": "Executed bill of sale lodged with the escrow partner pending closing.",
    "delivery.protocol": "Protocol of delivery and acceptance agreed in final form by both counsel.",
    "funding.balance": "Escrow partner confirms receipt of the balance of the purchase price.",
    "regulatory.flag_registration": "Optional: buyer's flag registration application filed in advance of closing.",
  };
  await asUser(client, USERS.buyerBroker.id);
  const condIds = {};
  for (const [i, [code, title, category, resp, opts]] of conditions.entries()) {
    const r = await client.query(
      `insert into public.closing_conditions (transaction_id, code, title, description, category, responsible_party_role, required,
         requires_evidence, linked_verification_id, linked_funding_kind, verification_kind, verification_subject_role, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [IDS.tx, code, title, descriptions[code], category, resp, !opts.optional, "evidence" in opts,
        opts.verification ?? null, opts.funding ?? null, opts.vkind ?? null, opts.vsubject ?? null, (i + 1) * 10]);
    condIds[code] = r.rows[0].id;
  }

  // ---- settlement schedule (itemized, simulated) ------------------------
  await asUser(client, USERS.buyerCounsel.id);
  const sched = await client.query(
    `insert into public.settlement_schedules (transaction_id, currency, scheduled_closing_at, closing_location, notes)
     values ($1,'EUR','2027-02-26T10:00:00Z','Antibes, France (illustrative)',
       'Simulated closing statement. Disbursements would be executed solely by the escrow partner under its own controls.') returning id`,
    [IDS.tx]);
  const items = [
    ["buyer", "debit", "purchase_price", "Purchase price — M/Y Aurelia Nova", "Valdane Marine Holdings S.à r.l.", 25_000_000],
    ["buyer", "credit", "deposit_credit", "Deposit held by escrow partner", "Harbourline Escrow Trust", 2_500_000],
    ["buyer", "debit", "escrow_fee", "Escrow partner fee", "Harbourline Escrow Trust", 18_500],
    ["buyer", "debit", "registry_fee", "Flag registration and survey of tonnage", "Flag registry (illustrative)", 6_200],
    ["buyer", "debit", "legal_fees", "Buyer counsel fees", "Tan Whitfield LLP", 42_000],
    ["seller", "credit", "purchase_price", "Purchase price — M/Y Aurelia Nova", "Meridian Straits Family Office", 25_000_000],
    ["seller", "debit", "lien_discharge", "Discharge of registered mortgage", "Nordhavn Credit AG (fictional lender)", 3_400_000],
    ["seller", "debit", "commission", "Brokerage commission — central agent (5%)", "Northmoor Yachting SAS", 1_250_000],
    ["seller", "debit", "commission", "Brokerage commission — buyer's broker (5%)", "Aster & Keel Yacht Brokerage", 1_250_000],
    ["seller", "debit", "legal_fees", "Seller counsel fees", "Moreau Albrecht Avocats", 35_000],
  ];
  for (const [i, [party, direction, category, description, payee, major]] of items.entries()) {
    await client.query(
      `insert into public.settlement_line_items (schedule_id, transaction_id, party, direction, category, description, payee_label, amount_minor, currency, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7,$8,'EUR',$9)`,
      [sched.rows[0].id, IDS.tx, party, direction, category, description, payee, EUR(major), (i + 1) * 10]);
  }

  // ---- buyer's broker consents to the pay-at-closing fee from its commission
  await asUser(client, USERS.buyerBroker.id);
  await client.query(
    `select public.authorize_closing_fee($1, (select id from public.settlement_line_items
       where transaction_id = $1 and category = 'commission' and payee_label = 'Aster & Keel Yacht Brokerage'), $2)`,
    [IDS.tx, ORGS.buyerBroker.id]);

  // ---- open the closing room and work through completed conditions -----
  await asUser(client, USERS.buyerBroker.id);
  await client.query("update public.transactions set status = 'active' where id = $1", [IDS.tx]);
  const satisfy = async (code, userKey, evidence = null) => {
    await asUser(client, USERS[userKey].id);
    await client.query("update public.closing_conditions set status = 'satisfied', evidence_document_id = coalesce($2, evidence_document_id) where id = $1",
      [condIds[code], evidence]);
  };
  await satisfy("buyer.kyb", "buyerCounsel");
  await satisfy("seller.kyb", "sellerCounsel");
  await satisfy("buyer.proof_of_funds", "buyerBroker");
  await satisfy("parties.sanctions", "buyerCounsel");
  await satisfy("funding.payment_details", "buyerCounsel");
  await satisfy("funding.deposit", "escrow");
  await satisfy("inspection.sea_trial", "buyerBroker", docs.sea_trial);
  await satisfy("class.in_class", "sellerBroker", docs.class_certificate);

  // ---- simulated institutional FX quote for the balance -----------------
  await asUser(client, null);
  // The buyer holds US dollars. 1 EUR = 1.1000 USD (fictional indicative rate); USD amount = EUR amount × rate
  await client.query(
    `insert into public.fx_quotes (transaction_id, requested_by, provider, sell_currency, buy_currency, sell_amount_minor, buy_amount_minor,
       rate, margin_bps, status, valid_until, provider_reference)
     values ($1,$2,'ebury_mock','USD','EUR',$3,$4,1.1000000000,18,'indicative', now() + interval '24 hours','EBY-SIM-Q-AUR1-0001')`,
    [IDS.tx, USERS.buyer.id, 2_475_000_000, EUR(22_500_000)]);

  // ---- additional fictional transactions (multi-asset) ------------------
  await asUser(client, USERS.outsider.id);
  await client.query(
    `insert into public.transactions (id, reference, title, asset_id, asset_class, template_key, created_by_org_id, created_by, currency, price_minor, deposit_minor, target_closing_date)
     values ($1,'CL-2026-ALT7','Acquisition of Altair LR-7 business jet',$2,'aircraft','aircraft.pre_owned_sale',$3,$4,'USD',$5,$6,'2027-04-15')`,
    [IDS.txJet, IDS.jet, ORGS.outsider.id, USERS.outsider.id, 3_850_000_000, 385_000_000]);
  await client.query(
    "insert into public.transaction_participants (transaction_id, organization_id, party_role, lead_user_id, added_by) values ($1,$2,'buyer',$3,$3)",
    [IDS.txJet, ORGS.outsider.id, USERS.outsider.id]);
  await client.query(
    `insert into public.closing_conditions (transaction_id, code, title, category, responsible_party_role, required, requires_evidence, sort_order)
     values ($1,'inspection.pre_purchase','Pre-purchase inspection completed','inspection','buyer',true,true,10)`, [IDS.txJet]);

  await asUser(client, USERS.buyer.id);
  await client.query(
    `insert into public.transactions (id, reference, title, asset_id, asset_class, template_key, created_by_org_id, created_by, currency, price_minor, deposit_minor, target_closing_date)
     values ($1,'CL-2026-SOL3','Acquisition of Villa Solenne',$2,'real_estate','real_estate.residential_purchase',$3,$4,'EUR',$5,$6,'2027-06-30')`,
    [IDS.txVilla, IDS.villa, ORGS.buyer.id, USERS.buyer.id, EUR(14_750_000), EUR(1_475_000)]);
  for (const [k, role] of [["buyer", "buyer"], ["buyerCounsel", "buyer_counsel"]]) {
    await client.query(
      "insert into public.transaction_participants (transaction_id, organization_id, party_role, lead_user_id, added_by) values ($1,$2,$3,$4,$5)",
      [IDS.txVilla, ORGS[k].id, role, USERS[k].id, USERS.buyer.id]);
  }
  await asUser(client, null);
  return { docs, condIds, verif };
}

export function localDiskStorage(root) {
  return {
    async put(p, bytes) {
      const full = path.join(root, p);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, bytes, { mode: 0o600 });
    },
  };
}
