import { Chip } from '@heroui/react'
import { Bot, Pause, User } from 'lucide-react'
import type { DealStatus, MessageSource } from '../data/types'
import { STATUS_COLOR } from '../lib/statuses'

export function StatusChip({ status, size = 'sm' }: { status: DealStatus; size?: 'sm' | 'md' }) {
  return (
    <Chip color={STATUS_COLOR[status]} size={size} variant="soft">
      {status}
    </Chip>
  )
}

/** A score of 0 means nothing has scored the deal yet — shown as "—", not "0". */
export function LeadScoreChip({ score }: { score: number }) {
  if (score === 0) {
    return (
      <Chip color="default" size="sm" variant="tertiary">
        <Chip.Label>—</Chip.Label>
      </Chip>
    )
  }
  // Neutral on purpose: amber is reserved for "needs a human", so a score must
  // not borrow it. Only a strong lead (80+) earns a colour.
  return (
    <Chip color={score >= 80 ? 'success' : 'default'} size="sm" variant="soft">
      {score}
    </Chip>
  )
}

/**
 * v3's Badge is an anchored notification dot, so the Auto/Manual marker the
 * brief calls a "badge" is built from Chip, which is what the docs recommend
 * for standalone labels.
 */
export function SourceBadge({ source }: { source: MessageSource }) {
  return source === 'auto' ? (
    <Chip color="accent" size="sm" variant="soft">
      <Bot className="size-3" />
      <Chip.Label>Auto</Chip.Label>
    </Chip>
  ) : (
    <Chip color="default" size="sm" variant="soft">
      <User className="size-3" />
      <Chip.Label>Manual</Chip.Label>
    </Chip>
  )
}

/** Amber everywhere means "a human needs to step in". */
export function NeedsReplyChip() {
  return (
    <Chip color="warning" size="sm" variant="soft">
      <Pause className="size-3" />
      <Chip.Label>Needs Reply</Chip.Label>
    </Chip>
  )
}

/**
 * Shown instead of AiModeIndicator on channels the AI never touches. Neutral on
 * purpose: this is not a warning state, it is simply how the channel works.
 */
export function ManualChannelChip() {
  return (
    <Chip color="default" size="sm" variant="soft">
      <User className="size-3" />
      <Chip.Label>Manual Channel</Chip.Label>
    </Chip>
  )
}

export function AiModeIndicator({ paused }: { paused: boolean }) {
  return paused ? (
    <Chip color="warning" size="sm" variant="soft">
      <Pause className="size-3" />
      <Chip.Label>AI Paused</Chip.Label>
    </Chip>
  ) : (
    <Chip color="accent" size="sm" variant="soft">
      <span className="size-1.5 rounded-full bg-accent" />
      <Chip.Label>AI Active</Chip.Label>
    </Chip>
  )
}
