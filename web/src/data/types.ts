/**
 * Only `whatsapp` and `email` are monitored by the AI (see AUTOMATED_CHANNELS in
 * lib/statuses). The rest are manual-only: the manager logs those conversations
 * by hand, and no AI reply is ever generated for them.
 */
export type ContactChannel = 'whatsapp' | 'email' | 'instagram' | 'linkedin' | 'slack' | 'other'

export type DealStatus =
  | 'New Inquiry'
  | 'Qualifying'
  | 'Negotiation'
  | 'Contract Sent'
  | 'Approved'
  | 'Content Delivery'
  | 'Completed'
  | 'Rejected'

/**
 * `manual_only` marks a deal on a channel the AI never touches. It is a distinct
 * value rather than an absent field so TypeScript flags every branch that has to
 * account for it.
 */
export type AiMode = 'auto' | 'paused_for_human' | 'manual_only'

/** 'ai' messages are sent automatically; 'manager' messages are typed by a human. */
export type MessageSender = 'brand' | 'ai' | 'manager'

export type MessageSource = 'auto' | 'manual'

export interface BusinessProfile {
  displayName: string
  bio: string
  replyToneSop: string
  nicheCategory: string
}

export interface RateCard {
  id: string
  deliverableType: string
  price: number
  currency: string
  isActive: boolean
}

export interface AvailabilityDay {
  id: string
  /** ISO date, YYYY-MM-DD */
  date: string
  isAvailable: boolean
  note: string
}

export interface BrandDeal {
  id: string
  brandName: string
  contactChannel: ContactChannel
  status: DealStatus
  /** 0-100 */
  leadScore: number
  proposedBudget: number
  ourOffer: number
  brandCounterOffer: number
  aiMode: AiMode
  /** ISO timestamp */
  lastContactAt: string
  /** Shown in the "Needs Manual Response" panel when aiMode is 'paused_for_human'. */
  pauseReason?: string
  aiSummary?: string
  /** WhatsApp chat id or email address. Filled by n8n. */
  contactIdentifier?: string
  /** Sender display name (WAHA pushName). */
  contactName?: string
  /** Fields the AI extracts from the conversation. */
  produk?: string
  deliverable?: string
  timeline?: string
}

export interface ChatMessage {
  id: string
  dealId: string
  sender: MessageSender
  messageText: string
  source: MessageSource
  /** ISO timestamp */
  sentAt: string
}

export interface DealStatusLogEntry {
  id: string
  dealId: string
  oldStatus: DealStatus | null
  newStatus: DealStatus
  /** ISO timestamp */
  changedAt: string
}
