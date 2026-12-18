-- =====================================================================
-- CloseLayer — core schema
-- All monetary amounts are stored as BIGINT minor units (e.g. euro cents).
-- FX rates are stored as NUMERIC (exact decimal). No floating point money.
-- Every financial record carries is_simulation = true and a CHECK forbids
-- anything else: this prototype cannot represent real funds.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Identity & tenancy
-- ---------------------------------------------------------------------
create table public.organizations (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 2 and 160),
  slug          text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  kind          text not null check (kind in (
                  'family_office','private_buyer','seller_entity','brokerage',
                  'law_firm','escrow_partner','financial_institution','corporate')),
  jurisdiction  text not null check (char_length(jurisdiction) between 2 and 80),
  is_fictional  boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.users (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null unique,
  full_name   text not null default '' check (char_length(full_name) <= 160),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.memberships (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  user_id          uuid not null references public.users(id) on delete cascade,
  role             text not null check (role in ('owner','admin','member','viewer')),
  title            text not null default '' check (char_length(title) <= 120),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index memberships_user_idx on public.memberships(user_id);

-- ---------------------------------------------------------------------
-- Assets (asset-class specific data lives in identifiers/attributes and is
-- validated by the asset-class module in application code)
-- ---------------------------------------------------------------------
create table public.assets (
  id               uuid primary key default gen_random_uuid(),
  owner_org_id     uuid not null references public.organizations(id) on delete restrict,
  asset_class      text not null check (asset_class in (
                     'yacht','aircraft','real_estate','fine_art','vehicle','commercial_equipment',
                     'precious_metals','jewelry')),
  name             text not null check (char_length(name) between 2 and 160),
  jurisdiction     text not null default '' check (char_length(jurisdiction) <= 80),
  identifiers      jsonb not null default '{}'::jsonb check (jsonb_typeof(identifiers) = 'object'),
  attributes       jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  is_fictional     boolean not null default true,
  created_by       uuid references public.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index assets_owner_idx on public.assets(owner_org_id);

-- ---------------------------------------------------------------------
-- Transactions
-- ---------------------------------------------------------------------
create table public.transactions (
  id                   uuid primary key default gen_random_uuid(),
  reference            text not null unique check (reference ~ '^CL-[0-9]{4}-[0-9A-Z]{4,8}$'),
  title                text not null check (char_length(title) between 3 and 200),
  asset_id             uuid not null references public.assets(id) on delete restrict,
  asset_class          text not null,
  template_key         text not null,
  created_by_org_id    uuid not null references public.organizations(id) on delete restrict,
  created_by           uuid references public.users(id) on delete set null,
  status               text not null default 'draft' check (status in (
                         'draft','active','ready_to_close','authorized',
                         'settlement_confirmed','closed','on_hold','cancelled')),
  currency             char(3) not null check (currency ~ '^[A-Z]{3}$'),
  price_minor          bigint not null check (price_minor > 0),
  deposit_minor        bigint not null default 0 check (deposit_minor >= 0),
  target_closing_date  date,
  approval_epoch       integer not null default 1 check (approval_epoch >= 1),
  version              integer not null default 1 check (version >= 1),
  is_simulation        boolean not null default true check (is_simulation),
  idempotency_key      text unique,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (deposit_minor <= price_minor)
);

create table public.transaction_participants (
  id               uuid primary key default gen_random_uuid(),
  transaction_id   uuid not null references public.transactions(id) on delete cascade,
  organization_id  uuid not null references public.organizations(id) on delete restrict,
  party_role       text not null check (party_role in (
                     'buyer','seller','buyer_broker','seller_broker',
                     'buyer_counsel','seller_counsel','escrow_agent','observer')),
  lead_user_id     uuid references public.users(id) on delete set null,
  added_by         uuid references public.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  unique (transaction_id, party_role, organization_id)
);
-- one organization per principal role on a transaction
create unique index participants_principal_role_uq
  on public.transaction_participants(transaction_id, party_role)
  where party_role in ('buyer','seller','buyer_counsel','seller_counsel','escrow_agent');
create index participants_org_idx on public.transaction_participants(organization_id);

-- ---------------------------------------------------------------------
-- Documents (files live in private object storage; DB holds metadata)
-- ---------------------------------------------------------------------
create table public.documents (
  id               uuid primary key default gen_random_uuid(),
  transaction_id   uuid not null references public.transactions(id) on delete cascade,
  owner_org_id     uuid not null references public.organizations(id) on delete restrict,
  category         text not null check (category in (
                     'title','bill_of_sale','purchase_agreement','inspection_report',
                     'survey','classification','registry','kyc','proof_of_funds',
                     'protocol_of_delivery','closing_statement','other')),
  title            text not null check (char_length(title) between 2 and 200),
  visibility       text not null default 'all_parties' check (visibility in ('all_parties','owner_only')),
  review_status    text not null default 'submitted' check (review_status in ('submitted','under_review','accepted','rejected')),
  current_version  integer not null default 0,
  created_by       uuid references public.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index documents_tx_idx on public.documents(transaction_id);

create table public.document_versions (
  id               uuid primary key default gen_random_uuid(),
  document_id      uuid not null references public.documents(id) on delete cascade,
  transaction_id   uuid not null references public.transactions(id) on delete cascade,
  version          integer not null check (version >= 1),
  storage_path     text not null unique,
  file_name        text not null check (char_length(file_name) between 1 and 255),
  mime_type        text not null,
  size_bytes       bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  sha256           text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_by      uuid references public.users(id) on delete set null,
  idempotency_key  text unique,
  created_at       timestamptz not null default now(),
  unique (document_id, version)
);

-- ---------------------------------------------------------------------
-- Partner-sourced records (written only by the integration service)
-- ---------------------------------------------------------------------
create table public.verification_records (
  id                  uuid primary key default gen_random_uuid(),
  transaction_id      uuid not null references public.transactions(id) on delete cascade,
  subject_org_id      uuid not null references public.organizations(id) on delete restrict,
  kind                text not null check (kind in (
                        'kyc','kyb','proof_of_funds','sanctions_screening','payment_details','title_search')),
  provider            text not null,
  status              text not null check (status in ('pending','in_review','verified','rejected','expired')),
  provider_reference  text not null,
  summary             text not null default '',
  amount_minor        bigint check (amount_minor is null or amount_minor >= 0),
  currency            char(3),
  verified_at         timestamptz,
  expires_at          timestamptz,
  is_simulation       boolean not null default true check (is_simulation),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (provider, provider_reference)
);
create index verification_tx_idx on public.verification_records(transaction_id);

create table public.fx_quotes (
  id                  uuid primary key default gen_random_uuid(),
  transaction_id      uuid not null references public.transactions(id) on delete cascade,
  requested_by        uuid references public.users(id) on delete set null,
  provider            text not null,
  sell_currency       char(3) not null,
  buy_currency        char(3) not null,
  sell_amount_minor   bigint not null check (sell_amount_minor > 0),
  buy_amount_minor    bigint not null check (buy_amount_minor > 0),
  rate                numeric(20,10) not null check (rate > 0),
  margin_bps          integer not null default 0 check (margin_bps between 0 and 500),
  status              text not null default 'indicative' check (status in ('indicative','accepted','expired','superseded')),
  valid_until         timestamptz not null,
  provider_reference  text not null unique,
  accepted_by         uuid references public.users(id) on delete set null,
  accepted_at         timestamptz,
  is_simulation       boolean not null default true check (is_simulation),
  created_at          timestamptz not null default now(),
  check (sell_currency <> buy_currency)
);
create index fx_tx_idx on public.fx_quotes(transaction_id);

create table public.funding_confirmations (
  id                  uuid primary key default gen_random_uuid(),
  transaction_id      uuid not null references public.transactions(id) on delete cascade,
  provider            text not null,
  kind                text not null check (kind in ('deposit','balance','disbursement')),
  status              text not null check (status in ('pending','confirmed','rejected')),
  amount_minor        bigint not null check (amount_minor > 0),
  currency            char(3) not null,
  provider_reference  text not null,
  provider_event_id   text not null,
  approval_epoch      integer,
  confirmed_at        timestamptz,
  is_simulation       boolean not null default true check (is_simulation),
  created_at          timestamptz not null default now(),
  unique (provider, provider_event_id)
);
create index funding_tx_idx on public.funding_confirmations(transaction_id);

-- Inbound partner events, deduplicated by (provider, provider_event_id)
create table public.integration_events (
  id                 uuid primary key default gen_random_uuid(),
  provider           text not null,
  provider_event_id  text not null,
  event_type         text not null,
  transaction_id     uuid references public.transactions(id) on delete cascade,
  organization_id    uuid references public.organizations(id) on delete cascade,
  payload            jsonb not null default '{}'::jsonb,
  received_at        timestamptz not null default now(),
  unique (provider, provider_event_id)
);

-- ---------------------------------------------------------------------
-- Closing conditions, approvals and settlement are SEPARATE records.
-- ---------------------------------------------------------------------
create table public.closing_conditions (
  id                      uuid primary key default gen_random_uuid(),
  transaction_id          uuid not null references public.transactions(id) on delete cascade,
  code                    text not null check (code ~ '^[a-z0-9_.]{2,64}$'),
  title                   text not null check (char_length(title) between 3 and 200),
  description             text not null default '',
  category                text not null check (category in (
                            'verification','funding','inspection','documentation','legal','regulatory','custom')),
  responsible_party_role  text not null check (responsible_party_role in (
                            'buyer','seller','buyer_broker','seller_broker',
                            'buyer_counsel','seller_counsel','escrow_agent')),
  required                boolean not null default true,
  status                  text not null default 'open' check (status in ('open','satisfied','waived','failed')),
  requires_evidence       boolean not null default false,
  evidence_document_id    uuid references public.documents(id) on delete set null,
  linked_verification_id  uuid references public.verification_records(id) on delete set null,
  linked_funding_kind     text check (linked_funding_kind in ('deposit','balance','disbursement')),
  -- which partner verification can satisfy this condition (template metadata)
  verification_kind       text check (verification_kind in (
                            'kyc','kyb','proof_of_funds','sanctions_screening','payment_details','title_search')),
  verification_subject_role text check (verification_subject_role in ('buyer','seller')),
  waiver_reason           text,
  resolved_by             uuid references public.users(id) on delete set null,
  resolved_at             timestamptz,
  sort_order              integer not null default 100,
  version                 integer not null default 1,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (transaction_id, code)
);
create index conditions_tx_idx on public.closing_conditions(transaction_id);

create table public.approval_records (
  id               uuid primary key default gen_random_uuid(),
  transaction_id   uuid not null references public.transactions(id) on delete cascade,
  kind             text not null check (kind in ('legal_authorization','release_consent')),
  party_role       text not null check (party_role in ('buyer','seller','buyer_counsel','seller_counsel')),
  organization_id  uuid not null references public.organizations(id) on delete restrict,
  decided_by       uuid not null references public.users(id) on delete restrict,
  decision         text not null check (decision in ('approve','revoke')),
  approval_epoch   integer not null,
  statement        text not null default '' check (char_length(statement) <= 1000),
  created_at       timestamptz not null default now(),
  check ((kind = 'legal_authorization' and party_role in ('buyer_counsel','seller_counsel'))
      or (kind = 'release_consent' and party_role in ('buyer','seller')))
);
-- duplicate submissions of the same approval at the same epoch are rejected
create unique index approvals_no_duplicate_uq
  on public.approval_records(transaction_id, kind, party_role, approval_epoch)
  where decision = 'approve';
create index approvals_tx_idx on public.approval_records(transaction_id, approval_epoch);

create table public.settlement_schedules (
  id                     uuid primary key default gen_random_uuid(),
  transaction_id         uuid not null unique references public.transactions(id) on delete cascade,
  currency               char(3) not null,
  scheduled_closing_at   timestamptz,
  closing_location       text not null default '',
  notes                  text not null default '',
  is_simulation          boolean not null default true check (is_simulation),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create table public.settlement_line_items (
  id              uuid primary key default gen_random_uuid(),
  schedule_id     uuid not null references public.settlement_schedules(id) on delete cascade,
  transaction_id  uuid not null references public.transactions(id) on delete cascade,
  party           text not null check (party in ('buyer','seller')),
  direction       text not null check (direction in ('debit','credit')),
  category        text not null check (category in (
                    'purchase_price','deposit_credit','commission','legal_fees','escrow_fee',
                    'registry_fee','survey_fee','lien_discharge','tax','adjustment','net_proceeds')),
  description     text not null check (char_length(description) between 2 and 200),
  payee_label     text not null default '' check (char_length(payee_label) <= 160),
  amount_minor    bigint not null check (amount_minor > 0),
  currency        char(3) not null,
  sort_order      integer not null default 100,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index settlement_items_tx_idx on public.settlement_line_items(transaction_id);

-- ---------------------------------------------------------------------
-- Audit (append-only, hash-chained)
-- ---------------------------------------------------------------------
create table public.audit_events (
  id               uuid primary key default gen_random_uuid(),
  seq              bigserial not null unique,
  transaction_id   uuid references public.transactions(id) on delete restrict,
  organization_id  uuid references public.organizations(id) on delete restrict,
  actor_user_id    uuid references public.users(id) on delete set null,
  actor_kind       text not null default 'user' check (actor_kind in ('user','system','partner')),
  action           text not null check (action ~ '^[a-z_]+\.[a-z_.]+$'),
  entity_type      text not null,
  entity_id        uuid,
  payload          jsonb not null default '{}'::jsonb,
  idempotency_key  text unique,
  prev_hash        text not null,
  hash             text not null unique,
  created_at       timestamptz not null default now()
);
create index audit_tx_idx on public.audit_events(transaction_id, seq desc);
create index audit_org_idx on public.audit_events(organization_id, seq desc);

-- ---------------------------------------------------------------------
-- SaaS billing (simulation)
-- ---------------------------------------------------------------------
create table public.subscriptions (
  id                     uuid primary key default gen_random_uuid(),
  organization_id        uuid not null unique references public.organizations(id) on delete cascade,
  plan                   text not null check (plan in ('starter','professional','enterprise')),
  status                 text not null check (status in ('trialing','active','past_due','canceled')),
  seats                  integer not null default 5 check (seats between 1 and 1000),
  billing_interval       text not null default 'year' check (billing_interval in ('month','year')),
  amount_minor           bigint not null check (amount_minor >= 0),
  currency               char(3) not null default 'EUR',
  provider               text not null default 'stripe_mock',
  provider_customer_ref  text not null,
  current_period_end     timestamptz not null,
  is_simulation          boolean not null default true check (is_simulation),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
