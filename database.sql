-- ============================================================
-- influenceOS - database export for CCP401 submission
-- Part 1: schema (tables, constraints, triggers, grants)
-- Part 2: data exported from the live Supabase project on 3 Dec 2026
-- Personal phone numbers and email addresses are replaced with dummies.
-- Run the whole file in Supabase SQL Editor on an EMPTY project.
-- ============================================================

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


-- ============================================================
-- Part 2: data
-- ============================================================
set session_replication_role = replica;  -- skip triggers while loading history
truncate business_profile, rate_card, availability, brand_deals, chat_history, deal_status_log, pipeline_snapshot cascade;

-- business_profile: 1 rows
insert into business_profile select * from json_populate_record(null::business_profile, '{"id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "display_name": "Nadia Prameswari", "bio": "Content creator lifestyle & beauty. Fokus konten review produk yang jujur dan storytelling sehari-hari.", "reply_tone_sop": "Ramah tapi profesional. Pakai bahasa Indonesia semi-formal. Jangan pakai emoji berlebihan. Selalu konfirmasi ulang scope deliverable sebelum sepakat harga.", "niche_category": "Beauty & Skincare", "updated_at": "2026-11-23T15:34:13.549+00:00", "manager_phone": "6281200000001"}');

-- rate_card: 6 rows
insert into rate_card select * from json_populate_record(null::rate_card, '{"id": "7b6e1620-18a8-4ad8-92d3-d14c0ca9ac2a", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "deliverable_type": "Event Attendance (1 hari)", "price": 20000000, "currency": "IDR", "is_active": true, "created_at": "2026-08-16T00:57:38.494109+00:00"}');
insert into rate_card select * from json_populate_record(null::rate_card, '{"id": "612fd957-8d15-4266-a6ad-659c2e880f41", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "deliverable_type": "1x TikTok Video", "price": 2000000, "currency": "IDR", "is_active": true, "created_at": "2026-08-16T00:57:38.494109+00:00"}');
insert into rate_card select * from json_populate_record(null::rate_card, '{"id": "e82b6b2c-e036-45e6-82c5-c1b97c4880b5", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "deliverable_type": "1x YouTube Integration", "price": 6000000, "currency": "IDR", "is_active": true, "created_at": "2026-08-16T00:57:38.494109+00:00"}');
insert into rate_card select * from json_populate_record(null::rate_card, '{"id": "9f3846fe-9ff5-4bd3-9da0-9d58431f04f3", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "deliverable_type": "3x Instagram Story", "price": 3000000, "currency": "IDR", "is_active": true, "created_at": "2026-08-16T00:57:38.494109+00:00"}');
insert into rate_card select * from json_populate_record(null::rate_card, '{"id": "fa9fd324-1370-498c-8188-74fa7aea5e35", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "deliverable_type": "1x Instagram Feed Post", "price": 3000000, "currency": "IDR", "is_active": true, "created_at": "2026-08-16T00:57:38.494109+00:00"}');
insert into rate_card select * from json_populate_record(null::rate_card, '{"id": "9e330ef5-7f04-4071-aae2-684d9773f732", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "deliverable_type": "1x Instagram Reels (60s)", "price": 5000000, "currency": "IDR", "is_active": true, "created_at": "2026-08-16T00:57:38.494109+00:00"}');

-- availability: 2 rows
insert into availability select * from json_populate_record(null::availability, '{"id": "d940b34d-fa1a-4760-bbb0-acef1be895b6", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "date": "2026-11-25", "is_available": false, "note": ""}');
insert into availability select * from json_populate_record(null::availability, '{"id": "99e188f8-960f-4328-978c-9df17d195b4b", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "date": "2026-11-24", "is_available": true, "note": ""}');

-- brand_deals: 9 rows
insert into brand_deals select * from json_populate_record(null::brand_deals, '{"id": "e752a799-72a8-4a92-98f9-2a6fe7069f11", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "brand_name": "Glow Studio", "contact_channel": "instagram", "contact_identifier": null, "email_thread_id": null, "status": "New Inquiry", "lead_score": 0, "proposed_budget": 0, "our_offer": 0, "brand_counter_offer": 0, "ai_mode": "manual_only", "pause_reason": null, "ai_summary": null, "pending_buffer": [], "last_contact_at": "2026-12-03T08:32:14.267+00:00", "created_at": "2026-12-03T08:32:15.577884+00:00", "contact_name": null, "produk": null, "deliverable": null, "timeline": null}');
insert into brand_deals select * from json_populate_record(null::brand_deals, '{"id": "feb270cc-2a9b-8d96-b6dd-1e4b7e443b66", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "brand_name": "Cortex Study App", "contact_channel": "email", "contact_identifier": "seed-cortex-study-app@example.com", "email_thread_id": "seed-thread-cortex-study-app", "status": "New Inquiry", "lead_score": 68, "proposed_budget": 4000000, "our_offer": 0, "brand_counter_offer": 0, "ai_mode": "paused_for_human", "pause_reason": "Minta eksklusivitas 90 hari, di luar SOP", "ai_summary": "Cortex Study App minta 1 Reels dengan budget Rp 4.000.000 (rate card Rp 5.000.000) dan eksklusivitas 90 hari untuk dua kategori: beauty dan aplikasi belajar. SOP membatasi eksklusivitas maksimal 30 hari, jadi perlu keputusan manager.", "pending_buffer": [], "last_contact_at": "2026-11-28T02:00:00+00:00", "created_at": "2026-11-27T01:30:00+00:00", "contact_name": null, "produk": null, "deliverable": null, "timeline": null}');
insert into brand_deals select * from json_populate_record(null::brand_deals, '{"id": "7f048e28-4852-8099-c66e-077593059807", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "brand_name": "Nomad Coffee Co.", "contact_channel": "whatsapp", "contact_identifier": "628190000008@c.us", "email_thread_id": null, "status": "Negotiation", "lead_score": 91, "proposed_budget": 6000000, "our_offer": 6500000, "brand_counter_offer": 5500000, "ai_mode": "auto", "pause_reason": null, "ai_summary": null, "pending_buffer": [], "last_contact_at": "2026-11-27T05:36:00+00:00", "created_at": "2026-11-25T03:15:00+00:00", "contact_name": null, "produk": null, "deliverable": null, "timeline": null}');
insert into brand_deals select * from json_populate_record(null::brand_deals, '{"id": "8b4e3339-4369-242d-0f5c-e320ca97426a", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "brand_name": "Solstice Eyewear", "contact_channel": "whatsapp", "contact_identifier": "628190000009@c.us", "email_thread_id": null, "status": "Negotiation", "lead_score": 79, "proposed_budget": 5000000, "our_offer": 7000000, "brand_counter_offer": 5000000, "ai_mode": "paused_for_human", "pause_reason": "Counter-offer di bawah harga minimum", "ai_summary": "Solstice Eyewear nawar Rp 5.000.000 untuk Reels + TikTok, padahal di rate card Rp 7.000.000 (29% di bawah). Mereka bilang bakal jadi kolab rutin tiap kuartal di 2027, jadi mungkin layak dikasih pengecualian manual.", "pending_buffer": [], "last_contact_at": "2026-11-26T09:21:00+00:00", "created_at": "2026-11-24T04:00:00+00:00", "contact_name": null, "produk": null, "deliverable": null, "timeline": null}');
insert into brand_deals select * from json_populate_record(null::brand_deals, '{"id": "53613848-e6e4-0822-6f4c-3a112599e9e0", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "brand_name": "Meridian Coffee Roasters", "contact_channel": "instagram", "contact_identifier": "seed-meridian-coffee-roasters", "email_thread_id": null, "status": "Qualifying", "lead_score": 0, "proposed_budget": 15000000, "our_offer": 0, "brand_counter_offer": 0, "ai_mode": "manual_only", "pause_reason": null, "ai_summary": null, "pending_buffer": [], "last_contact_at": "2026-11-19T12:40:00+00:00", "created_at": "2026-11-18T14:10:00+00:00", "contact_name": null, "produk": null, "deliverable": null, "timeline": null}');
insert into brand_deals select * from json_populate_record(null::brand_deals, '{"id": "1c0e08c6-c0a0-ca15-3e39-5abce0dc25de", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "brand_name": "Lumen Beauty Bar", "contact_channel": "whatsapp", "contact_identifier": "628190000018@c.us", "email_thread_id": null, "status": "Completed", "lead_score": 85, "proposed_budget": 8000000, "our_offer": 8000000, "brand_counter_offer": 8000000, "ai_mode": "auto", "pause_reason": null, "ai_summary": null, "pending_buffer": [], "last_contact_at": "2026-11-22T04:00:00+00:00", "created_at": "2026-11-01T03:00:00+00:00", "contact_name": null, "produk": null, "deliverable": null, "timeline": null}');
insert into brand_deals select * from json_populate_record(null::brand_deals, '{"id": "43684847-dab0-437c-90d1-c1185944fe06", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "brand_name": "Kopi Kenangan", "contact_channel": "whatsapp", "contact_identifier": "100000000000001@lid", "email_thread_id": null, "status": "New Inquiry", "lead_score": 85, "proposed_budget": 2000000, "our_offer": 0, "brand_counter_offer": 0, "ai_mode": "paused_for_human", "pause_reason": "Brand menanyakan skema pembayaran, di luar info yang aku pegang dan perlu diputuskan tim", "ai_summary": null, "pending_buffer": [], "last_contact_at": "2026-12-03T08:08:51.444+00:00", "created_at": "2026-09-15T13:56:00.434904+00:00", "contact_name": "Raka", "produk": "Kopi susu gula aren botol", "deliverable": "1x TikTok Video", "timeline": "minggu depan"}');
insert into brand_deals select * from json_populate_record(null::brand_deals, '{"id": "25b28bc5-57ca-42fb-a385-3daddb99081c", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "brand_name": "Teh Segar", "contact_channel": "email", "contact_identifier": "brand.tester@example.com", "email_thread_id": "<demo-thread-teh-segar@example.com>", "status": "New Inquiry", "lead_score": 75, "proposed_budget": 5000000, "our_offer": 0, "brand_counter_offer": 0, "ai_mode": "paused_for_human", "pause_reason": "Email selalu lewat manager (FR13)", "ai_summary": "Teh Segar mengajak kerja sama membuat 1 Instagram Reels untuk bulan depan dengan budget 5 juta, dan menanyakan ketersediaan. Belum ada detail eksklusivitas, revisi, kontrak, atau pembayaran sehingga manager perlu mengonfirmasi hal-hal tersebut sebelum menyetujui.", "pending_buffer": [], "last_contact_at": "2026-11-30T10:37:58.861+00:00", "created_at": "2026-11-30T07:21:05.786732+00:00", "contact_name": "Raka Pratama", "produk": "Teh Botol", "deliverable": "1 Instagram Reels", "timeline": "bulan depan"}');
insert into brand_deals select * from json_populate_record(null::brand_deals, '{"id": "d99febbe-b3ab-495b-a90c-a06630bde377", "business_id": "23dd4f17-a2e1-42dc-bd23-40d6f96a0cfa", "brand_name": "Glowlab Skincare", "contact_channel": "email", "contact_identifier": "brand.tester@example.com", "email_thread_id": null, "status": "New Inquiry", "lead_score": 85, "proposed_budget": 6500000, "our_offer": 0, "brand_counter_offer": 0, "ai_mode": "paused_for_human", "pause_reason": "Email selalu lewat manager (FR13)", "ai_summary": "Rina dari Glowlab Skincare mengajak Nadia mereview serum baru dengan deliverables 1 video TikTok dan 1 post Instagram, timeline 2 minggu setelah produk diterima, budget Rp 6.500.000 termasuk revisi 1x. Mereka meminta eksklusivitas kategori skincare selama 30 hari dan berencana mengirim kontrak minggu ini. Yang perlu diputuskan manager adalah kesediaan eksklusivitas, ketentuan revisi, dan kontrak; detail skema pembayaran belum disebutkan.", "pending_buffer": [], "last_contact_at": "2026-11-23T17:09:24.681+00:00", "created_at": "2026-11-20T09:57:13.813256+00:00", "contact_name": "Brand Tester", "produk": "serum baru", "deliverable": "1 video TikTok dan 1 post Instagram", "timeline": "2 minggu setelah produk diterima"}');

-- chat_history: 42 rows
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "e7567eab-c38d-4ffd-8da6-b7cb9da7a0e7", "deal_id": "7f048e28-4852-8099-c66e-077593059807", "sender": "brand", "message_text": "Halo kak, aku dari Nomad Coffee Co. Kita mau launching cold brew baru dan pengen kolab sama Kak Nadia, 1 Reels + 1 TikTok. Budget kita sekitar 6jt.", "ai_intent": null, "source": "auto", "sent_at": "2026-11-25T03:15:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "5d15a3e6-b5aa-429f-9656-c4611b7781c9", "deal_id": "7f048e28-4852-8099-c66e-077593059807", "sender": "ai", "message_text": "Halo kak, makasih udah reach out! Untuk paket yang kakak sebut: 1x Instagram Reels Rp 5.000.000 dan 1x TikTok Rp 2.000.000. Kalau diambil bundling jadi Rp 6.500.000 aja kak. Rencana posting kapan ya?", "ai_intent": null, "source": "auto", "sent_at": "2026-11-25T03:16:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "bf9af055-ae69-4f21-aa80-a0aaa3707938", "deal_id": "7f048e28-4852-8099-c66e-077593059807", "sender": "brand", "message_text": "Posting awal Desember kak. 6,5jt agak di atas budget kita, bisa 5,5jt gak?", "ai_intent": null, "source": "auto", "sent_at": "2026-11-26T02:30:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "b8eec854-2bb0-456f-8d27-b9d465ed08e2", "deal_id": "feb270cc-2a9b-8d96-b6dd-1e4b7e443b66", "sender": "brand", "message_text": "Halo tim Kak Nadia, kami dari Cortex Study App. Kami ingin booking 1 Instagram Reels untuk kampanye semester baru, budget Rp 3.000.000. Mohon info ketersediaannya.", "ai_intent": null, "source": "auto", "sent_at": "2026-11-27T01:30:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "dddb86b0-e2c0-49ba-b97f-55188c4ec33b", "deal_id": "feb270cc-2a9b-8d96-b6dd-1e4b7e443b66", "sender": "manager", "message_text": "Halo kak, terima kasih sudah menghubungi. Untuk 1 Instagram Reels harganya Rp 5.000.000. Boleh info rencana tanggal posting dan apakah butuh hak pakai konten di luar akun Kak Nadia?", "ai_intent": null, "source": "manual", "sent_at": "2026-11-27T03:00:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "575f7124-4bb9-478f-b979-f6c57e7427bd", "deal_id": "feb270cc-2a9b-8d96-b6dd-1e4b7e443b66", "sender": "brand", "message_text": "Rencana posting minggu kedua Desember. Kami bisa naik ke Rp 4.000.000, tapi kami butuh eksklusivitas kategori 90 hari: tidak ada brand beauty maupun aplikasi belajar lain selama periode itu.", "ai_intent": null, "source": "auto", "sent_at": "2026-11-27T07:10:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "75d74d42-e761-40ee-9a97-da1b1752b427", "deal_id": "feb270cc-2a9b-8d96-b6dd-1e4b7e443b66", "sender": "brand", "message_text": "Kami tunggu kabarnya ya, kalau bisa minggu ini karena jadwal kampanye sudah mepet.", "ai_intent": null, "source": "auto", "sent_at": "2026-11-28T02:00:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "a0f0ff51-a1c6-4be8-9545-bbed5f3b0d3e", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "brand", "message_text": "aku Raka dari Kopi Kenangan", "ai_intent": null, "source": "auto", "sent_at": "2026-12-03T07:41:29.014373+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "1aee4afa-bd1a-42cd-b6a1-981fbec1c1c1", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "brand", "message_text": "Kak gimana?", "ai_intent": null, "source": "auto", "sent_at": "2026-12-03T07:57:01.809435+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "9eba0648-2b9b-4d3f-8eba-b5facab9a229", "deal_id": "25b28bc5-57ca-42fb-a385-3daddb99081c", "sender": "brand", "message_text": "Subjek: Promo Akhir Tahun: Diskon 50% Semua Kategori 🎉\n\nHalo Kak!\r\n\r\nPromo Akhir Tahun sudah dimulai! Nikmati diskon hingga 50% untuk semua\r\nkategori\r\nmulai 1â12 Desember 2026. Gratis ongkir tanpa minimum belanja.\r\n\r\nBelanja sekarang di aplikasi kami.\r\n\r\nKamu menerima email ini karena terdaftar di newsletter kami.\r\nBerhenti berlangganan: klik di sini.\r\n", "ai_intent": null, "source": "auto", "sent_at": "2026-11-30T07:43:00.303867+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "1ed69c51-ffaa-4279-b39d-b19ed850b1e6", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "brand", "message_text": "mau ajak kolab buat produk baru kita", "ai_intent": null, "source": "auto", "sent_at": "2026-12-03T07:41:37.611966+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "b34e089e-5913-4941-afaf-8c2b1cbbaa99", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "manager", "message_text": "Halo kak Raka, aku managernya kak Nadia. Untuk scope 1 video TikTok produk kopi susu gula aren botol dengan posting minggu depan, rate-nya Rp 2.000.000 ya kak. Kalau setuju, kita konfirmasi dan lanjut ya.", "ai_intent": null, "source": "manual", "sent_at": "2026-12-03T08:04:03.789996+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "80c02c76-293f-4642-b33b-f3fa21b4601c", "deal_id": "7f048e28-4852-8099-c66e-077593059807", "sender": "ai", "message_text": "Noted kak. 5,5jt masih di bawah yang bisa aku approve buat dua platform. Opsinya: tetap Rp 6.500.000 untuk Reels + TikTok, atau TikTok aja Rp 2.000.000. Kira-kira mana yang lebih cocok buat campaign-nya?", "ai_intent": null, "source": "auto", "sent_at": "2026-11-26T02:31:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "cf491268-f4a8-4997-b0a8-ced2731631bf", "deal_id": "7f048e28-4852-8099-c66e-077593059807", "sender": "brand", "message_text": "Aku diskusiin dulu sama marketing lead ya kak, kita sih lebih pengen dua-duanya.", "ai_intent": null, "source": "auto", "sent_at": "2026-11-27T05:35:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "91ca8a15-3f2a-4735-a8ca-9288291150a9", "deal_id": "7f048e28-4852-8099-c66e-077593059807", "sender": "ai", "message_text": "Siap kak, santai aja. Cuma info, slot Kak Nadia awal Desember udah mulai penuh, jadi kalau bisa kabarin sebelum 1 Desember biar tanggalnya bisa kita tahan ya.", "ai_intent": null, "source": "auto", "sent_at": "2026-11-27T05:36:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "5d41dead-e92b-4f63-8b09-051032903d41", "deal_id": "8b4e3339-4369-242d-0f5c-e320ca97426a", "sender": "brand", "message_text": "Halo, kami dari Solstice Eyewear. Mau ajak Kak Nadia buat campaign kacamata akhir tahun, Reels + TikTok. Kira-kira berapa ya?", "ai_intent": null, "source": "auto", "sent_at": "2026-11-24T04:00:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "cb8a998d-5803-4456-9113-54f3c3e9c0a9", "deal_id": "8b4e3339-4369-242d-0f5c-e320ca97426a", "sender": "ai", "message_text": "Halo kak, makasih udah ngajak Kak Nadia! Biar aku bisa kasih harga yang pas, boleh info rencana tanggal posting sama budget-nya kak?", "ai_intent": null, "source": "auto", "sent_at": "2026-11-24T04:01:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "b57f5724-0d37-477b-941a-d229f75af074", "deal_id": "8b4e3339-4369-242d-0f5c-e320ca97426a", "sender": "brand", "message_text": "Posting pertengahan Desember, budget kita maksimal 5jt. Kalau lancar, kita rencana jadiin kolab rutin tiap kuartal di 2027.", "ai_intent": null, "source": "auto", "sent_at": "2026-11-26T09:20:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "2b942134-f99a-4dd1-905b-dafd4d451b04", "deal_id": "8b4e3339-4369-242d-0f5c-e320ca97426a", "sender": "ai", "message_text": "Wah makasih infonya kak, rencana kuartalannya menarik banget. Untuk Reels + TikTok harganya Rp 7.000.000, jadi 5jt masih di bawah batas yang bisa aku terima. Aku teruskan ke manager Kak Nadia ya kak, biar beliau yang pertimbangkan kerja sama jangka panjangnya. Nanti dikabari lagi.", "ai_intent": null, "source": "auto", "sent_at": "2026-11-26T09:21:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "ab2582e7-a7cc-4c34-b5f0-b37dc7228765", "deal_id": "25b28bc5-57ca-42fb-a385-3daddb99081c", "sender": "brand", "message_text": "Subjek: Promo Akhir Tahun: Diskon 50% Semua Kategori 🎉\n\nHalo Kak!\r\n\r\nPromo Akhir Tahun sudah dimulai! Nikmati diskon hingga 50% untuk semua\r\nkategori\r\nmulai 1â12 Desember 2026. Gratis ongkir tanpa minimum belanja.\r\n\r\nBelanja sekarang di aplikasi kami.\r\n\r\nKamu menerima email ini karena terdaftar di newsletter kami.\r\nBerhenti berlangganan: klik di sini.\r\n", "ai_intent": null, "source": "auto", "sent_at": "2026-11-30T10:37:57.728904+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "2b3d978d-0a4a-46fc-9e75-70e516a969cf", "deal_id": "53613848-e6e4-0822-6f4c-3a112599e9e0", "sender": "manager", "message_text": "Founder Meridian (Bimo) DM langsung ke IG, gak lewat agensi. Mau ajak Kak Nadia ke opening outlet ketiga mereka di Senopati, sekitar pertengahan Desember. Budget awal sekitar 15jt, katanya fleksibel kalau formatnya cocok.", "ai_intent": null, "source": "manual", "sent_at": "2026-11-18T14:10:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "bbe44f12-af52-4fc9-a38a-35d177fb3917", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "ai", "message_text": "Halo kak Raka, boleh banget. Produk barunya apa nih kak?", "ai_intent": "inquiry", "source": "auto", "sent_at": "2026-12-03T07:42:01.215692+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "8d890a1e-bf98-4470-aa4a-9ec54fbf9fb0", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "brand", "message_text": "Oke kak, pembayarannya gimana ya?", "ai_intent": null, "source": "auto", "sent_at": "2026-12-03T08:08:26.225467+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "9c0886f4-e60d-4b82-a733-782a36db11fe", "deal_id": "53613848-e6e4-0822-6f4c-3a112599e9e0", "sender": "manager", "message_text": "Udah telepon buat kualifikasi. Scope-nya kemungkinan 1 Reels + Story 3x di hari opening, plus Kak Nadia datang langsung sekitar 2 jam. Kehadiran event di rate card Rp 20.000.000, jadi budget-nya masih kurang. Perlu dibahas: paket tanpa kehadiran, atau budget-nya naik.", "ai_intent": null, "source": "manual", "sent_at": "2026-11-19T04:25:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "3631d16a-ebe8-4619-8d05-0db6e109d1b8", "deal_id": "53613848-e6e4-0822-6f4c-3a112599e9e0", "sender": "manager", "message_text": "Udah minta Bimo kirim brief lewat email resmi biar prosesnya lewat alur biasa. Katanya minggu ini. Deal ditahan di Qualifying dulu sampai brief-nya masuk.", "ai_intent": null, "source": "manual", "sent_at": "2026-11-19T12:40:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "8feba68e-825c-46d7-ae00-1f10a21895a6", "deal_id": "1c0e08c6-c0a0-ca15-3e39-5abce0dc25de", "sender": "brand", "message_text": "Kak, campaign-nya udah beres! Dua konten tayang tepat waktu dan engagement-nya jauh di atas target kita. Pelunasan kita kirim minggu ini ya.", "ai_intent": null, "source": "auto", "sent_at": "2026-11-20T09:00:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "e80f8566-d464-489d-a8ee-bbac542d2c6b", "deal_id": "1c0e08c6-c0a0-ca15-3e39-5abce0dc25de", "sender": "ai", "message_text": "Makasih banyak kak! Seneng banget hasilnya bagus. Invoice pelunasan Rp 4.000.000 udah dikirim ke tim finance kakak ya. Ditunggu campaign berikutnya!", "ai_intent": null, "source": "auto", "sent_at": "2026-11-20T09:01:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "5fae4f90-9026-4f1b-bd0c-0c8ce35a0b2b", "deal_id": "1c0e08c6-c0a0-ca15-3e39-5abce0dc25de", "sender": "brand", "message_text": "Pelunasan udah ditransfer ya kak. Makasih, seneng kerja sama kalian!", "ai_intent": null, "source": "auto", "sent_at": "2026-11-22T04:00:00+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "aa55c112-273d-4601-a2c1-4e0a19d01780", "deal_id": "25b28bc5-57ca-42fb-a385-3daddb99081c", "sender": "brand", "message_text": "Subjek: Kolaborasi Reels - Brand Teh Botol\n\n Halo, kami dari Teh Segar ingin kerja sama 1 Instagram Reels bulan depan,\r\nbudget 5 juta. Mohon info ketersediaannya.\r\n", "ai_intent": null, "source": "auto", "sent_at": "2026-11-30T07:21:05.974639+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "59331615-e530-4259-b5be-3b8024e29684", "deal_id": "d99febbe-b3ab-495b-a90c-a06630bde377", "sender": "brand", "message_text": "Subjek: Ajakan kolaborasi review produk — Glowlab Skincare\n\nHalo tim Nadia,\r\n\r\nSaya Rina dari Glowlab Skincare. Kami mau ajak Nadia review serum baru kami, 1 video TikTok dan 1 post Instagram, timeline konten 2 minggu setelah produk diterima. Budget kami Rp 6.500.000 untuk paket itu, sudah termasuk revisi 1x. Kami juga minta eksklusivitas kategori skincare selama 30 hari. Kalau cocok, kami kirim kontrak minggu ini.\r\n\r\nTerima kasih, Rina â Brand Partnership Glowlab", "ai_intent": null, "source": "auto", "sent_at": "2026-11-20T10:08:51.345926+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "9c1e1321-0ba4-4f6c-b994-22b14b7bdd1b", "deal_id": "d99febbe-b3ab-495b-a90c-a06630bde377", "sender": "manager", "message_text": "Halo Rina,\n\nTerima kasih atas ajakan dan informasi mengenai kolaborasi review serum baru Glowlab Skincare. Sebelum membahas harga, kami ingin konfirmasi ulang scope deliverable-nya: 1 video TikTok dan 1 post Instagram Feed, dengan timeline konten 2 minggu setelah produk diterima, serta revisi 1x. Apakah benar demikian?\n\nUntuk rate card kami, 1x TikTok Video adalah Rp 2.000.000 dan 1x Instagram Feed Post adalah Rp 3.000.000. Mengenai permintaan eksklusivitas kategori skincare selama 30 hari, kami perlu mendiskusikan ketentuannya lebih lanjut. Kami juga ingin tahu cakupan revisi 1x yang dimaksud serta rencana skema pembayaran dari Glowlab.\n\nKami terbuka untuk menerima kontrak, namun mohon berikan detailnya terlebih dahulu agar bisa kami tinjau. Ditunggu klarifikasinya.\n\nTerima kasih,\nTim Nadia Prameswari", "ai_intent": null, "source": "manual", "sent_at": "2026-11-23T17:09:29.082716+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "ec29cf6d-09e1-43b6-b021-7324b8ffaa2e", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "brand", "message_text": "Rate TikTok berapa kak?", "ai_intent": null, "source": "auto", "sent_at": "2026-12-03T07:43:51.665005+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "77f569ab-31a6-4808-bfa5-d7db7db998e8", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "ai", "message_text": "Boleh kak, soal skema pembayaran aku sampein ke tim dulu ya. Nanti dikabarin lagi lewat sini.", "ai_intent": "other", "source": "auto", "sent_at": "2026-12-03T08:08:51.435777+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "5fa0f241-72d5-4eb1-9817-cd0e4c01f5ab", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "ai", "message_text": "Rate TikTok-nya nanti aku kasih setelah brief-nya jelas ya kak. Produk barunya Kopi Kenangan apa dulu nih?", "ai_intent": "inquiry", "source": "auto", "sent_at": "2026-12-03T07:44:16.260193+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "19541784-5dd6-47ee-b58c-816f74ae877b", "deal_id": "e752a799-72a8-4a92-98f9-2a6fe7069f11", "sender": "manager", "message_text": "DM Instagram: minta 1 Reels bulan depan", "ai_intent": null, "source": "manual", "sent_at": "2026-12-03T08:32:15.837353+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "775d2735-dc63-446b-a021-f35815300275", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "brand", "message_text": "Produknya kopi susu gula aren botol, 1 video TikTok, posting minggu depan, budget 2jt", "ai_intent": null, "source": "auto", "sent_at": "2026-12-03T07:44:36.819597+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "7a8d2140-4a13-43f9-a4bb-1d544e55fcf5", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "ai", "message_text": "Rate 1 video TikTok Rp 2.000.000 kak, pas sama budget-nya. Tanggal tayangnya minggu depan udah fix belum?", "ai_intent": "negotiation", "source": "auto", "sent_at": "2026-12-03T07:45:02.136112+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "39835b00-06be-4ce4-8647-7d4c0966e5a3", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "brand", "message_text": "Kalau Reels berapa kak?", "ai_intent": null, "source": "auto", "sent_at": "2026-12-03T07:46:54.228324+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "7bdb2bc3-eb1a-4966-8cc7-4dc75e35eda4", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "ai", "message_text": "Kalau Reels belum ada di rate card yang aku pegang kak, jadi aku cek dulu ke tim ya.", "ai_intent": "inquiry", "source": "auto", "sent_at": "2026-12-03T07:47:21.88856+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "aa8e87ae-b861-47a7-86a7-6379b7f31c14", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "brand", "message_text": "Kak boleh ngobrol langsung sama managernya aja?", "ai_intent": null, "source": "auto", "sent_at": "2026-12-03T07:50:00.516938+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "838802d7-a8e7-4b6b-9d77-4399612d45cc", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "ai", "message_text": "Boleh kak, aku sampein ke manager dulu ya. Nanti dikabarin lagi lewat sini.", "ai_intent": "handoff_request", "source": "auto", "sent_at": "2026-12-03T07:50:25.377463+00:00"}');
insert into chat_history select * from json_populate_record(null::chat_history, '{"id": "9a9b47ee-a10a-4cda-a17e-4a5c3693aac7", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "sender": "brand", "message_text": "Halo kak", "ai_intent": null, "source": "auto", "sent_at": "2026-12-03T07:41:20.125216+00:00"}');

-- deal_status_log: 12 rows
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "6692212f-9430-4bba-8181-3aec509e0e25", "deal_id": "e752a799-72a8-4a92-98f9-2a6fe7069f11", "old_status": null, "new_status": "New Inquiry", "changed_at": "2026-12-03T08:32:15.577884+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "44276e73-59e3-4713-a12f-d14c3bedede1", "deal_id": "e752a799-72a8-4a92-98f9-2a6fe7069f11", "old_status": "New Inquiry", "new_status": "Rejected", "changed_at": "2026-12-03T08:32:36.302689+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "b45528a3-c72f-4d71-92cd-18d95ee188c9", "deal_id": "e752a799-72a8-4a92-98f9-2a6fe7069f11", "old_status": "Rejected", "new_status": "New Inquiry", "changed_at": "2026-12-03T08:35:21.616809+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "811cfb4b-d69f-438d-836e-d1baea3c94ad", "deal_id": "43684847-dab0-437c-90d1-c1185944fe06", "old_status": null, "new_status": "New Inquiry", "changed_at": "2026-09-15T13:56:00.434904+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "4dbeed8b-3f69-4b22-8604-43eb2810e2cb", "deal_id": "d99febbe-b3ab-495b-a90c-a06630bde377", "old_status": null, "new_status": "New Inquiry", "changed_at": "2026-11-20T09:57:13.813256+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "56751f2f-aa45-4645-a838-45ac7710fe80", "deal_id": "7f048e28-4852-8099-c66e-077593059807", "old_status": "Qualifying", "new_status": "Negotiation", "changed_at": "2026-11-26T02:30:00+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "047fd790-0aac-47dd-b519-f85975101efc", "deal_id": "8b4e3339-4369-242d-0f5c-e320ca97426a", "old_status": "Qualifying", "new_status": "Negotiation", "changed_at": "2026-11-26T09:20:00+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "e8b5d5a8-f068-4166-a0df-d18b35d6547d", "deal_id": "feb270cc-2a9b-8d96-b6dd-1e4b7e443b66", "old_status": null, "new_status": "New Inquiry", "changed_at": "2026-11-27T01:30:00+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "f6396afd-254e-4270-a2fa-3c7b3d781c38", "deal_id": "53613848-e6e4-0822-6f4c-3a112599e9e0", "old_status": null, "new_status": "New Inquiry", "changed_at": "2026-11-18T14:10:00+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "557d8381-fa06-4e7c-8b14-002610fd7c7f", "deal_id": "53613848-e6e4-0822-6f4c-3a112599e9e0", "old_status": "New Inquiry", "new_status": "Qualifying", "changed_at": "2026-11-19T04:25:00+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "1527460f-8ec9-4c7f-8d81-e1ccd8ff820e", "deal_id": "1c0e08c6-c0a0-ca15-3e39-5abce0dc25de", "old_status": "Content Delivery", "new_status": "Completed", "changed_at": "2026-11-22T04:00:00+00:00"}');
insert into deal_status_log select * from json_populate_record(null::deal_status_log, '{"id": "92891ad2-4972-4f92-a8cc-56f153d997f3", "deal_id": "25b28bc5-57ca-42fb-a385-3daddb99081c", "old_status": null, "new_status": "New Inquiry", "changed_at": "2026-11-30T07:21:05.786732+00:00"}');

-- pipeline_snapshot: 0 rows

set session_replication_role = origin;
