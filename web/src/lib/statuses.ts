import type { ContactChannel, DealStatus } from '../data/types'

/** Column order for the Kanban board and the "Deals by Stage" chart. */
export const PIPELINE_STAGES: DealStatus[] = [
  'New Inquiry',
  'Qualifying',
  'Negotiation',
  'Contract Sent',
  'Approved',
  'Content Delivery',
  'Completed',
  'Rejected',
]

/** HeroUI v3 colors — note there is no `primary`, the brand color is `accent`. */
export type HeroColor = 'default' | 'accent' | 'success' | 'warning' | 'danger'

export const STATUS_COLOR: Record<DealStatus, HeroColor> = {
  'New Inquiry': 'default',
  Qualifying: 'default',
  Negotiation: 'accent',
  'Contract Sent': 'accent',
  Approved: 'success',
  'Content Delivery': 'success',
  Completed: 'success',
  Rejected: 'danger',
}

/**
 * Stage dot colour (Kanban column header, Overview pipeline list). Only a small
 * square ever carries it, so the board itself stays neutral. Grey while a deal
 * is early, blue while it is being worked, green once it is won, red if lost.
 */
export const STATUS_BAR: Record<DealStatus, string> = {
  'New Inquiry': 'bg-zinc-300',
  Qualifying: 'bg-zinc-400',
  Negotiation: 'bg-accent/60',
  'Contract Sent': 'bg-accent',
  Approved: 'bg-success/50',
  'Content Delivery': 'bg-success/75',
  Completed: 'bg-success',
  Rejected: 'bg-danger',
}

export const CHANNEL_LABEL: Record<ContactChannel, string> = {
  whatsapp: 'WhatsApp',
  email: 'Email',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  slack: 'Slack',
  other: 'Other',
}

/**
 * The only channels the AI monitors and replies on. Everything else is logged by
 * hand: no auto-replies, no `paused_for_human`, no AI badges anywhere in the UI.
 */
export const AUTOMATED_CHANNELS: ContactChannel[] = ['whatsapp', 'email']

/** Single source of truth for every AI-vs-manual branch in the UI. */
export function isAutomatedChannel(channel: ContactChannel): boolean {
  return AUTOMATED_CHANNELS.includes(channel)
}

/**
 * Email is monitored (the AI summarizes it) but never auto-replied, so it can
 * never be handed back to the AI. Only WhatsApp can resume auto-reply.
 */
export function canAutoReply(channel: ContactChannel): boolean {
  return channel === 'whatsapp'
}

/** Stages where the deal is still live and worth acting on. */
export const ACTIVE_STAGES: DealStatus[] = [
  'New Inquiry',
  'Qualifying',
  'Negotiation',
  'Contract Sent',
  'Approved',
  'Content Delivery',
]

export function leadScoreColor(score: number): HeroColor {
  if (score >= 80) return 'success'
  if (score >= 60) return 'warning'
  return 'default'
}

/** Signed-in manager shown in the sidebar. Single-tenant, no auth. */
export const manager = {
  name: 'Demo Manager',
  role: 'Talent Manager',
  initials: 'DM',
}

export const nicheCategories = [
  'Beauty & Skincare',
  'Fashion & Apparel',
  'Food & Beverage',
  'Fitness & Wellness',
  'Travel & Lifestyle',
  'Tech & Gadgets',
  'Parenting & Family',
]

export const currencies = ['IDR', 'USD', 'SGD']
