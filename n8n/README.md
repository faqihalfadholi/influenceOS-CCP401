# n8n workflows

Exports of the four n8n workflows. Import them in n8n with **Workflows → Import from File**, then reconnect the credentials as described in the main `README.md`.

| File | Workflow | Purpose |
|---|---|---|
| `wa-inbound.json` | 01 - Main Inbound (WhatsApp) | Message intake, 20-second debounce, AI reply and data extraction, AI-to-Human Handoff, loop breaker |
| `email-inbound.json` | Email Inbound | Reads new emails over IMAP, summarises them with the AI, creates or updates a deal for manager review |
| `dashboard-api.json` | Dashboard API | Webhooks `manual-reply` and `ai-draft` used by the dashboard |
| `daily.json` | Daily | Sends the 08:00 reminder to the manager's WhatsApp |

Credentials are not included. Phone numbers in the exports are placeholders.
