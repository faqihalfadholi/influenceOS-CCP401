# influenceOS

**An automated brand-deal and CRM system for content creators.**

| | |
|---|---|
| Project | Design and Development of influenceOS, an Automated Brand-Deal and CRM System for Content Creators |
| Student | Muhammad Faqih Al Fadholi (C30109230069) |
| Course | CPP401 Final Project, Bachelor of ICT (Hons), Asia e University, September 2026 semester |
| Supervisor | Mr Nurul Zulfadhli |

influenceOS helps one content creator and their manager handle brand-deal enquiries:

- **WhatsApp:** an AI assistant replies to brands automatically. It asks for the brief first, quotes prices from the rate card only once the brief is clear, and hands the chat to the manager when a person is needed.
- **Email:** enquiries are summarised by the AI and turned into deals. Email is never answered automatically; the manager always replies.
- **Dashboard:** a web app where the manager sees every deal on one pipeline, reads every conversation, takes over a chat, and edits the business profile and rate card.

> All brand names, people, phone numbers and email addresses in this repository are dummies.

---

## Screenshots

### Overview
![Overview dashboard](docs/images/overview.png)

### Pipeline: every deal from WhatsApp, email and Instagram on one Kanban board
![Pipeline](docs/images/pipeline.png)

### Deal detail: the AI negotiates using the rate card (WhatsApp, auto mode)
![WhatsApp deal handled by the AI](docs/images/deal-whatsapp-auto.png)

### Deal detail: an email enquiry with an AI summary for the manager
![Email deal with AI summary](docs/images/deal-email.png)

### WhatsApp: the AI holds the price until the brief is clear
![AI asks for the brief before quoting](docs/images/whatsapp-price-after-brief.png)

### WhatsApp: AI-to-Human Handoff
The brand asks for a person. The AI signs off, the deal is paused, and the manager receives a HANDOFF alert.

![Handoff on WhatsApp](docs/images/whatsapp-handoff.png)

### Rate card and business profile (the AI reads both on every reply)
![Rate card](docs/images/rate-card.png)
![Business profile](docs/images/business-profile.png)

---

## How it works

![System architecture](docs/images/architecture.png)

1. A brand sends a WhatsApp message. **WAHA** passes it to the **n8n** workflow *WA Inbound*.
2. n8n finds or creates the deal in **Supabase**, waits 20 seconds so that several quick bubbles get one reply, and checks whether the AI is allowed to reply (`ai_mode`).
3. The AI model (DeepSeek through OpenRouter) writes the reply using the chat history, the business profile (tone SOP) and the active rate card. It also extracts the deal data: brand, product, deliverable, timeline, budget, and lead score.
4. If the brand asks for a person, or asks something outside the SOP, the AI hands off: the deal is paused and the manager gets a WhatsApp alert.
5. Email enquiries go through the workflow *Email Inbound*. They are summarised and saved as deals, but never answered automatically.
6. The manager uses the **React dashboard**. It updates in real time, can generate an AI draft, sends replies to WhatsApp through the workflow *Dashboard API*, and can hand the chat back to the AI.
7. Every morning at 08:00 the workflow *Daily* sends the manager a reminder about deals with no contact for more than 3 days.

The WhatsApp workflow in n8n (35 nodes):

![n8n WhatsApp workflow](docs/images/n8n-wa-workflow.png)

---

## What is in this repository

| Path | What it contains |
|---|---|
| [`web/`](web) | Dashboard source code: React 19, TypeScript, Vite, HeroUI v3, Tailwind CSS 4. Seven screens: Overview, Pipeline, Deal Detail, Business Profile, Rate Card, Availability, Chat Log |
| [`n8n/`](n8n) | The four n8n workflows, exported from the running server |
| [`database.sql`](database.sql) | The full database in one file: 7 tables, constraints, triggers, and the data used in testing (dummy data) |
| [`supabase/schema.sql`](supabase/schema.sql) | Database schema only, without test data |
| [`supabase/reset-demo.sql`](supabase/reset-demo.sql) | Resets the WhatsApp test deal before a test run |
| [`docs/images/`](docs/images) | Screenshots and diagrams used in this README |

### The n8n workflows

| File | Workflow | What it does |
|---|---|---|
| `wa-inbound.json` | WA Inbound | Receives WhatsApp messages, 20-second debounce, AI reply and data extraction, handoff, loop breaker for automated senders |
| `email-inbound.json` | Email Inbound | Reads new emails over IMAP, summarises them, creates or updates a deal, and ignores newsletters |
| `dashboard-api.json` | Dashboard API | Webhooks `manual-reply` and `ai-draft`, used by the dashboard |
| `daily.json` | Daily | 08:00 follow-up reminder to the manager |

### The database

![Entity Relationship Diagram](docs/images/erd.png)

`brand_deals.ai_mode` is the main switch. `auto` means the AI replies, `paused_for_human` means the manager replies, and `manual_only` marks deals logged by hand (for example from Instagram). A database constraint ties it to the channel, so an email deal can never be switched to automatic replies.

---

## Test results

The system was tested with real phones and a real mailbox (black-box, scenario-based). **13 of 14 test cases passed.**

| Area | Test cases | Result |
|---|---|---|
| Debounce, price withheld until the brief is clear, deal data extraction | TC-01 to TC-04 | Passed |
| AI-to-Human Handoff, manual reply, hand back to AI | TC-05 to TC-08 | Passed |
| Email review, daily reminder, rate card edit, Instagram logging | TC-09 to TC-12 | Passed |
| Newsletter ignored by Email Inbound | TC-14 | Passed after fix |
| AI stops when an automated sender (operator bot) replies endlessly | TC-13 | Fixed, not retested end to end |

The full test table, with n8n execution numbers and screenshots, is in Chapter 5 of the report.

---

## Installation

### Requirements

- Docker, for n8n and WAHA. Tested on Zorin OS 18.1 (Linux), Intel Core i5, 8 GB RAM.
- Node.js 20 or newer and npm, for the dashboard.
- A free Supabase account and an OpenRouter API key.
- One WhatsApp number for the bot, scanned once in WAHA, and a second number for the manager.
- An email mailbox with IMAP enabled. Zoho Mail was used in testing.

### Step 1: Database (Supabase)

1. Create a new Supabase project.
2. Open **SQL Editor**, paste the whole `database.sql`, and click **Run**. This creates the 7 tables and loads the test data.
3. In **Database → Replication**, turn on Realtime for `brand_deals` and `chat_history`.
4. From **Project Settings → API**, copy the **Project URL**, the **anon key** and the **service_role key**. The service_role key is only for n8n; never put it in the dashboard.

### Step 2: WhatsApp gateway (WAHA)

```bash
docker run -d --name waha -p 3003:3000 devlikeapro/waha:latest
```

Open `http://localhost:3003`, start the `default` session, and scan the QR code with the bot's WhatsApp.

### Step 3: n8n

```bash
docker run -d --name n8n -p 5678:5678 -v n8n_data:/home/node/.n8n n8nio/n8n:latest
```

1. Open `http://localhost:5678` and create the owner account.
2. Go to **Settings → Community Nodes → Install** and install `@devlikeapro/n8n-nodes-waha`.
3. Create these credentials:

| Credential name | Type | Value |
|---|---|---|
| `Supabase account` | Supabase API | Project URL + **service_role** key |
| `OpenRouter account 2` | OpenRouter | OpenRouter API key |
| `WAHA account` | WAHA API | `http://<host>:3003` + WAHA API key (if set) |
| `IMAP influenceOS` | IMAP | Mailbox host, user, app password |

4. Go to **Workflows → Import from File** and import the four files in `n8n/`.
5. Open each workflow, re-select the credentials if n8n marks them, then click **Activate**.
6. Replace the placeholder manager numbers with your own: `6281200000001` in `daily.json`, and `100000000000001@lid` in the loop alert of `wa-inbound.json`.
7. Set the manager number that the handoff alert uses (digits only):

   ```sql
   update business_profile set manager_phone = '6281234567890';
   ```

### Step 4: Dashboard

```bash
cd web
npm install
```

Create `web/.env.local`:

```
VITE_SUPABASE_URL=https://<your-project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
VITE_N8N_WEBHOOK_BASE=http://localhost:5678/webhook
```

Then run:

```bash
npm run dev
```

Open `http://localhost:5173`. There is no login (single-tenant prototype).

### Quick test

| Test | Action | Expected result |
|---|---|---|
| WhatsApp enquiry | Send "Halo kak, mau kerja sama 1 TikTok" to the bot | One AI reply about 20 s after the last bubble; a new deal appears on the Pipeline |
| Price after brief | Ask "Rate TikTok berapa?" before giving a brief, then give product, timeline and budget | The AI asks for the brief first, then quotes the rate card price |
| Handoff | Send "Boleh ngobrol langsung sama managernya?" | The manager gets a WhatsApp alert; the deal shows **AI Paused** |
| Manual reply | On the paused deal, click **AI Draft**, edit, and click **Send via WhatsApp** | The brand receives it; the message is labelled **Manual** |
| Email enquiry | Email the bot mailbox asking for a collaboration | A new deal with an AI summary appears, with no automatic reply |

---

## Notes and limitations

- Row Level Security is off and the dashboard has no login. This keeps the prototype simple and is not meant for production.
- WAHA is an unofficial WhatsApp gateway, and the server runs on a laptop.
- The AI does not yet read the availability calendar.
- API keys and credentials are not included. Add your own in n8n and in `web/.env.local`.
