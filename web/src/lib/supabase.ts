import { createClient } from '@supabase/supabase-js'
import type {
  AvailabilityDay,
  BrandDeal,
  BusinessProfile,
  ChatMessage,
  DealStatusLogEntry,
  RateCard,
} from '../data/types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !key) {
  throw new Error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY belum diisi di web/.env.local')
}

/** Anon/publishable key only. The service_role key never goes into the client. */
export const supabase = createClient(url, key)

/* ---- Row shapes (snake_case, as stored in Postgres) ---- */

type Row = Record<string, unknown>

const num = (v: unknown) => (v == null ? 0 : Number(v))
const str = (v: unknown) => (v == null ? '' : String(v))
const opt = (v: unknown) => (v == null || v === '' ? undefined : String(v))

/* ---- DB -> app ---- */

export function rowToDeal(r: Row): BrandDeal {
  return {
    id: str(r.id),
    brandName: str(r.brand_name) || str(r.contact_name) || 'Unknown brand',
    contactChannel: r.contact_channel as BrandDeal['contactChannel'],
    status: r.status as BrandDeal['status'],
    leadScore: num(r.lead_score),
    proposedBudget: num(r.proposed_budget),
    ourOffer: num(r.our_offer),
    brandCounterOffer: num(r.brand_counter_offer),
    aiMode: r.ai_mode as BrandDeal['aiMode'],
    lastContactAt: str(r.last_contact_at ?? r.created_at),
    pauseReason: opt(r.pause_reason),
    aiSummary: opt(r.ai_summary),
    contactIdentifier: opt(r.contact_identifier),
    contactName: opt(r.contact_name),
    produk: opt(r.produk),
    deliverable: opt(r.deliverable),
    timeline: opt(r.timeline),
  }
}

export function rowToMessage(r: Row): ChatMessage {
  return {
    id: str(r.id),
    dealId: str(r.deal_id),
    sender: r.sender as ChatMessage['sender'],
    messageText: str(r.message_text),
    source: (r.source ?? 'auto') as ChatMessage['source'],
    sentAt: str(r.sent_at),
  }
}

export function rowToLog(r: Row): DealStatusLogEntry {
  return {
    id: str(r.id),
    dealId: str(r.deal_id),
    oldStatus: (r.old_status ?? null) as DealStatusLogEntry['oldStatus'],
    newStatus: r.new_status as DealStatusLogEntry['newStatus'],
    changedAt: str(r.changed_at),
  }
}

export function rowToRate(r: Row): RateCard {
  return {
    id: str(r.id),
    deliverableType: str(r.deliverable_type),
    price: num(r.price),
    currency: str(r.currency) || 'IDR',
    isActive: r.is_active !== false,
  }
}

export function rowToDay(r: Row): AvailabilityDay {
  return {
    id: str(r.id),
    date: str(r.date),
    isAvailable: r.is_available !== false,
    note: str(r.note),
  }
}

export function rowToProfile(r: Row): BusinessProfile {
  return {
    displayName: str(r.display_name),
    bio: str(r.bio),
    replyToneSop: str(r.reply_tone_sop),
    nicheCategory: str(r.niche_category),
  }
}

/* ---- app -> DB ---- */

export const profileToRow = (p: BusinessProfile) => ({
  display_name: p.displayName,
  bio: p.bio,
  reply_tone_sop: p.replyToneSop,
  niche_category: p.nicheCategory,
})

export const rateToRow = (r: Omit<RateCard, 'id'>) => ({
  deliverable_type: r.deliverableType,
  price: r.price,
  currency: r.currency,
  is_active: r.isActive,
})
