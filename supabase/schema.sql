-- ============================================================
-- influenceOS: Supabase (PostgreSQL) schema
--
-- Setup order on a new Supabase project:
--   1. this file (tables, constraints, triggers, profile + initial rate card, GRANTs)
--      or database.sql in the project root, which also loads the test data
--   2. Supabase Dashboard: Database -> Replication -> enable Realtime
--      for the tables brand_deals and chat_history
-- ============================================================

create table business_profile (
  id             uuid primary key default gen_random_uuid(),
  display_name   text not null,
  bio            text not null default '',
  reply_tone_sop text not null default '',
  niche_category text not null default '',
  manager_phone  text,  -- manager WhatsApp number for HANDOFF alerts (digits only, 628xx)
  updated_at     timestamptz not null default now()
);

create table rate_card (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references business_profile(id) on delete cascade,
  deliverable_type text not null,
  price            numeric not null default 0,
  currency         text not null default 'IDR',
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);

create table availability (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references business_profile(id) on delete cascade,
  date         date not null,
  is_available boolean not null default true,
  note         text not null default '',
  unique (business_id, date)
);

create table brand_deals (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references business_profile(id) on delete cascade,
  brand_name          text not null,
  contact_channel     text not null
    check (contact_channel in ('whatsapp','email','instagram','linkedin','slack','other')),

  -- These two columns let n8n match an incoming message
  -- to the right deal (one deal per contact).
  contact_identifier  text,   -- WhatsApp id (628xx@c.us) or email address
  email_thread_id     text,   -- email thread id

  status              text not null default 'New Inquiry'
    check (status in ('New Inquiry','Qualifying','Negotiation','Contract Sent',
                      'Approved','Content Delivery','Completed','Rejected')),
  lead_score          numeric not null default 0,
  proposed_budget     numeric not null default 0,
  our_offer           numeric not null default 0,
  brand_counter_offer numeric not null default 0,

  -- The default 'auto' is only valid for WhatsApp. An email insert MUST set
  -- 'paused_for_human' and other channels MUST set 'manual_only',
  -- otherwise the constraint below rejects the row (failing loudly on purpose).
  ai_mode             text not null default 'auto'
    check (ai_mode in ('auto','paused_for_human','manual_only')),
  pause_reason        text,
  ai_summary          text,

  pending_buffer      jsonb not null default '[]'::jsonb,  -- legacy debounce buffer (unused)
  last_contact_at     timestamptz not null default now(),
  created_at          timestamptz not null default now(),

  -- Three channel policies, enforced at database level.
  -- Rule 2 matters most: email may NEVER be 'auto'. Without it, the
  -- "Resume AI auto-reply" control could start automatic replies
  -- in an email contract negotiation, which the policy forbids.
  constraint ai_mode_matches_channel check (
       (contact_channel = 'whatsapp' and ai_mode in ('auto','paused_for_human'))
    or (contact_channel = 'email'    and ai_mode = 'paused_for_human')
    or (contact_channel not in ('whatsapp','email') and ai_mode = 'manual_only')
  )
);

create index on brand_deals (contact_identifier);
create index on brand_deals (email_thread_id);
create index on brand_deals (status);

create table chat_history (
  id           uuid primary key default gen_random_uuid(),
  deal_id      uuid not null references brand_deals(id) on delete cascade,
  sender       text not null check (sender in ('brand','ai','manager')),
  message_text text not null,
  ai_intent    text,
  source       text not null check (source in ('auto','manual')),
  sent_at      timestamptz not null default now()
);

create index on chat_history (deal_id, sent_at);

create table deal_status_log (
  id         uuid primary key default gen_random_uuid(),
  deal_id    uuid not null references brand_deals(id) on delete cascade,
  old_status text,
  new_status text not null,
  changed_at timestamptz not null default now()
);

create index on deal_status_log (deal_id, changed_at);

-- Data source for the Overview sparkline. Filled by the n8n Daily workflow
-- and backfilled from deal_status_log.
create table pipeline_snapshot (
  id             uuid primary key default gen_random_uuid(),
  taken_on       date not null unique,
  pipeline_value numeric not null,
  active_deals   int not null,
  new_inquiries  int not null,
  needs_manual   int not null
);

-- ============================================================
-- Trigger: automatic status log.
-- The dashboard and n8n only update brand_deals.status; the log is written
-- here, so no code path can forget to record a status change.
-- ============================================================

create or replace function log_deal_status_change() returns trigger as $$
begin
  if tg_op = 'INSERT' then
    insert into deal_status_log (deal_id, old_status, new_status)
    values (new.id, null, new.status);
  elsif new.status is distinct from old.status then
    insert into deal_status_log (deal_id, old_status, new_status)
    values (new.id, old.status, new.status);
  end if;
  return new;
end;
$$ language plpgsql;

create trigger trg_log_deal_status_ins
  after insert on brand_deals
  for each row execute function log_deal_status_change();

create trigger trg_log_deal_status_upd
  after update on brand_deals
  for each row execute function log_deal_status_change();

-- ============================================================
-- Trigger: second half of the channel policy.
-- A manual-only deal must never have a message with source = 'auto'.
-- A CHECK constraint cannot span tables, so a trigger is used.
-- ============================================================

create or replace function enforce_manual_only_source() returns trigger as $$
begin
  if new.source = 'auto' and exists (
    select 1 from brand_deals d
    where d.id = new.deal_id and d.ai_mode = 'manual_only'
  ) then
    raise exception 'Deal manual-only tidak boleh punya chat_history source=auto';
  end if;
  return new;
end;
$$ language plpgsql;

create trigger trg_manual_only_source
  before insert on chat_history
  for each row execute function enforce_manual_only_source();

-- ============================================================
-- Creator profile and initial rate card
-- ============================================================

insert into business_profile (display_name, bio, reply_tone_sop, niche_category)
values (
  'Nadia Prameswari',
  'Content creator lifestyle & beauty. Fokus konten review produk yang jujur dan storytelling sehari-hari.',
  'Ramah tapi profesional. Pakai bahasa Indonesia semi-formal. Jangan pakai emoji berlebihan. Selalu konfirmasi ulang scope deliverable sebelum sepakat harga.',
  'Lifestyle & Beauty'
);

insert into rate_card (business_id, deliverable_type, price, currency, is_active)
select id, x.t, x.p, 'IDR', true
from business_profile,
lateral (values
  ('1x Instagram Reels (60s)', 15000000),
  ('1x Instagram Feed Post',    8000000),
  ('3x Instagram Story',        5000000),
  ('1x TikTok Video',          12000000),
  ('1x YouTube Integration',   25000000),
  ('Event Attendance (1 hari)',20000000)
) as x(t, p);

-- ============================================================
-- Access. Row Level Security is deliberately OFF (single-tenant, no login);
-- this is a scope simplification, not a production practice.
-- The GRANTs are still required when "Automatically expose new tables" is
-- turned off; without them n8n gets HTTP 403 even with RLS off.
-- ============================================================

alter table business_profile  disable row level security;
alter table rate_card         disable row level security;
alter table availability      disable row level security;
alter table brand_deals       disable row level security;
alter table chat_history      disable row level security;
alter table deal_status_log   disable row level security;
alter table pipeline_snapshot disable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;

-- ============================================================
-- Columns added later during development.
-- `if not exists` makes this section safe to run again.
-- ============================================================

-- Layer 5a: name of the person chatting. brand_name stays a
-- placeholder until the AI extracts the brand name.
alter table brand_deals add column if not exists contact_name text;

-- Layer 6a: deal data extracted by the AI from the conversation.
alter table brand_deals add column if not exists produk      text;
alter table brand_deals add column if not exists deliverable text;
alter table brand_deals add column if not exists timeline    text;

-- Note: brand_deals.pending_buffer is no longer used (debounce moved
-- to chat_history). It is kept for compatibility.

-- Constraint check: both inserts below MUST fail with
-- "violates check constraint ai_mode_matches_channel":
--   insert into brand_deals (business_id, brand_name, contact_channel, ai_mode)
--   select id, 'Test Gagal 1', 'instagram', 'auto' from business_profile;
--   insert into brand_deals (business_id, brand_name, contact_channel, ai_mode)
--   select id, 'Test Gagal 2', 'email', 'auto' from business_profile;
