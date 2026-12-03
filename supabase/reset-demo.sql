-- reset-demo.sql: returns the WhatsApp test deal to a "brand messaging for the first time" state.
-- Run it in the Supabase SQL Editor before a test run or demo.
-- It changes ONE deal only (test contact 100000000000001@lid); other deals are untouched.
-- PERMANENT: every message of this deal is deleted and cannot be restored.

begin;

-- 1) Delete the test conversation. The AI reads the last 30 messages as context,
--    so leftovers from earlier tests would make it answer stale topics.
delete from chat_history
where deal_id = '43684847-dab0-437c-90d1-c1185944fe06';

-- 2) Clear the extracted deal data and turn auto-reply back on.
update brand_deals set
  ai_mode         = 'auto',
  pause_reason    = null,
  ai_summary      = null,
  status          = 'New Inquiry',
  proposed_budget = 0,
  our_offer       = 0,
  lead_score      = 0,
  produk          = null,
  deliverable     = null,
  timeline        = null
where id = '43684847-dab0-437c-90d1-c1185944fe06';

commit;

-- Check: expect 0 messages and ai_mode = auto.
select
  (select count(*) from chat_history where deal_id = '43684847-dab0-437c-90d1-c1185944fe06') as jumlah_pesan,
  ai_mode, status, brand_name
from brand_deals
where id = '43684847-dab0-437c-90d1-c1185944fe06';
