/**
 * The two dashboard actions that leave the browser: sending a WhatsApp reply and
 * asking the AI for a draft. Contract: N8N_PLAN.md §5. Everything else writes
 * straight to Supabase.
 *
 * n8n writes the chat_history row and updates the deal itself, so callers must
 * not insert anything locally: realtime delivers the result.
 */

const BASE = import.meta.env.VITE_N8N_WEBHOOK_BASE as string | undefined

type Result<T> = { ok: true; data: T } | { ok: false; error: string }

async function post<T>(path: string, body: unknown): Promise<Result<T>> {
  if (!BASE) return { ok: false, error: 'VITE_N8N_WEBHOOK_BASE belum diisi di .env.local' }
  let res: Response
  try {
    res = await fetch(`${BASE}/webhook/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    })
  } catch {
    // Network-level failure: Tailscale off, Linux laptop asleep, or n8n down.
    return {
      ok: false,
      error: 'Gak bisa nyambung ke n8n. Cek Tailscale nyala dan laptop Linux hidup.',
    }
  }
  const json = (await res.json().catch(() => null)) as
    | ({ ok?: boolean; error?: string } & T)
    | null
  if (!res.ok || !json || json.ok === false) {
    return { ok: false, error: json?.error || `n8n error ${res.status}` }
  }
  return { ok: true, data: json }
}

export function sendManualReply(dealId: string, replyText: string, resumeAi: boolean) {
  return post<object>('manual-reply', {
    deal_id: dealId,
    reply_text: replyText,
    resume_ai: resumeAi,
  })
}

export async function requestAiDraft(dealId: string, instruction?: string) {
  const r = await post<{ draft: string }>('ai-draft', {
    deal_id: dealId,
    ...(instruction ? { instruction } : {}),
  })
  return r.ok ? ({ ok: true, draft: r.data.draft } as const) : r
}
