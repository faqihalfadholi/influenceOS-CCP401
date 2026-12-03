import { Card } from '@heroui/react'
import { useNavigate } from 'react-router-dom'
import type { BrandDeal } from '../data/types'
import { formatMoneyShort, relativeTime } from '../lib/format'
import { ChannelIcon } from './ChannelIcon'
import { LeadScoreChip, NeedsReplyChip } from './Indicators'

export function DealCard({ deal }: { deal: BrandDeal }) {
  const navigate = useNavigate()
  const paused = deal.aiMode === 'paused_for_human'

  return (
    <Card
      className={[
        'cursor-pointer gap-0 bg-surface p-3 transition-colors hover:border-zinc-300',
        paused ? 'border-l-2 border-l-warning' : '',
      ].join(' ')}
      onClick={() => navigate(`/deals/${deal.id}`)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          navigate(`/deals/${deal.id}`)
        }
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <ChannelIcon channel={deal.contactChannel} />
          <span className="truncate text-sm font-medium">{deal.brandName}</span>
        </div>
        <LeadScoreChip score={deal.leadScore} />
      </div>

      {deal.status === 'Negotiation' && (
        <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-separator pt-2">
          <div>
            <div className="text-[10px] text-muted">Our offer</div>
            <div className="text-xs font-semibold tabular-nums">
              {formatMoneyShort(deal.ourOffer)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-muted">Their counter</div>
            <div className="text-xs font-semibold tabular-nums">
              {formatMoneyShort(deal.brandCounterOffer)}
            </div>
          </div>
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted">{relativeTime(deal.lastContactAt)}</span>
        {paused && <NeedsReplyChip />}
      </div>
    </Card>
  )
}
