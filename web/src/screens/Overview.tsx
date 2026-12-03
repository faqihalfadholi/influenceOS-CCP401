import { ArrowRight } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageBody, PageHeader, Section } from '../components/AppShell'
import { ChannelIcon } from '../components/ChannelIcon'
import { SourceBadge, StatusChip } from '../components/Indicators'
import { formatMoneyShort, formatTimestamp, relativeTime } from '../lib/format'
import { ACTIVE_STAGES, isAutomatedChannel, PIPELINE_STAGES, STATUS_BAR } from '../lib/statuses'
import { useAppData } from '../store/AppDataContext'

/**
 * Overview is a work queue, not a report. The one question it answers first is
 * "which conversations need me right now?" — everything else is secondary and
 * sits below or beside that list, small.
 */
export function Overview() {
  const { deals, messages, statusLog } = useAppData()
  const navigate = useNavigate()

  const m = useMemo(() => {
    const active = deals.filter((d) => ACTIVE_STAGES.includes(d.status))
    // Newest handoff first, so a fresh one lands at the top of the queue.
    const paused = deals
      .filter((d) => isAutomatedChannel(d.contactChannel) && d.aiMode === 'paused_for_human')
      .sort((a, b) => b.lastContactAt.localeCompare(a.lastContactAt))
    const pipelineValue = active.reduce((s, d) => s + (d.ourOffer || d.proposedBudget), 0)

    const month = new Date().toISOString().slice(0, 7)
    const wonIds = statusLog
      .filter((l) => l.newStatus === 'Completed' && l.changedAt.slice(0, 7) === month)
      .map((l) => l.dealId)
    const wonValue = deals.filter((d) => wonIds.includes(d.id)).reduce((s, d) => s + d.ourOffer, 0)

    // Automation rate only counts channels the AI is responsible for.
    const automatedDealIds = new Set(
      deals.filter((d) => isAutomatedChannel(d.contactChannel)).map((d) => d.id),
    )
    const outbound = messages.filter((x) => x.sender !== 'brand' && automatedDealIds.has(x.dealId))
    const autoCount = outbound.filter((x) => x.source === 'auto').length

    return {
      active,
      paused,
      pipelineValue,
      wonCount: wonIds.length,
      wonValue,
      autoCount,
      manualCount: outbound.length - autoCount,
      autoRate: outbound.length ? (autoCount / outbound.length) * 100 : 0,
    }
  }, [deals, messages, statusLog])

  const stages = useMemo(
    () =>
      PIPELINE_STAGES.map((stage) => {
        const inStage = deals.filter((d) => d.status === stage)
        return {
          stage,
          count: inStage.length,
          value: inStage.reduce((s, d) => s + (d.ourOffer || d.proposedBudget), 0),
        }
      }),
    [deals],
  )
  const maxStage = Math.max(1, ...stages.map((s) => s.count))

  /** Live deals where the brand spoke last — the ball is in our court. */
  const awaitingReply = useMemo(() => {
    const lastSender = new Map<string, string>()
    for (const x of [...messages].sort((a, b) => a.sentAt.localeCompare(b.sentAt))) {
      lastSender.set(x.dealId, x.sender)
    }
    return deals
      .filter(
        (d) =>
          ACTIVE_STAGES.includes(d.status) &&
          d.aiMode !== 'paused_for_human' &&
          lastSender.get(d.id) === 'brand',
      )
      .sort((a, b) => b.leadScore - a.leadScore)
      .slice(0, 6)
  }, [deals, messages])

  /** Latest message per deal, so one chatty conversation can't fill the feed. */
  const recentActivity = useMemo(() => {
    const newest = new Map<string, (typeof messages)[number]>()
    for (const x of messages) {
      const seen = newest.get(x.dealId)
      if (!seen || x.sentAt > seen.sentAt) newest.set(x.dealId, x)
    }
    return [...newest.values()]
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
      .slice(0, 8)
      .map((x) => ({ msg: x, deal: deals.find((d) => d.id === x.dealId)! }))
      .filter((x) => x.deal)
  }, [messages, deals])

  const subtitle =
    m.paused.length === 0
      ? 'Nothing needs you. The AI is handling every conversation.'
      : `${m.paused.length} conversation${m.paused.length === 1 ? '' : 's'} waiting on you. The AI handled ${m.autoRate.toFixed(0)}% of replies.`

  return (
    <>
      <PageHeader subtitle={subtitle} title="Overview" />

      <PageBody className="flex flex-col gap-8">
        {/* One quiet line of numbers instead of four KPI tiles. */}
        <dl className="grid grid-cols-2 border border-border sm:grid-cols-4">
          <Metric label="Pipeline value" value={formatMoneyShort(m.pipelineValue)}>
            {m.active.length} active deals
          </Metric>
          <Metric label="Waiting on you" tone={m.paused.length ? 'warning' : undefined} value={m.paused.length}>
            AI paused
          </Metric>
          <Metric label="AI replies" value={`${m.autoRate.toFixed(0)}%`}>
            {m.autoCount} auto · {m.manualCount} by you
          </Metric>
          <Metric label="Won this month" value={m.wonCount ? formatMoneyShort(m.wonValue) : '—'}>
            {m.wonCount} deal{m.wonCount === 1 ? '' : 's'}
          </Metric>
        </dl>

        <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
          {/* ---------- The queue ---------- */}
          <Section
            className="xl:col-span-8"
            count={m.paused.length}
            title="Waiting on you"
            description="The AI stopped and handed these back. Newest on top."
          >
            {m.paused.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">
                Nothing waiting. The AI is handling everything.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted">
                    <th className="px-4 py-2 font-medium">Brand</th>
                    <th className="px-4 py-2 font-medium">Why the AI stopped</th>
                    <th className="hidden px-4 py-2 font-medium md:table-cell">Stage</th>
                    <th className="px-4 py-2 text-right font-medium">Since</th>
                  </tr>
                </thead>
                <tbody>
                  {m.paused.map((deal) => (
                    <tr
                      key={deal.id}
                      className="cursor-pointer border-b border-separator last:border-0 hover:bg-surface-tertiary"
                      onClick={() => navigate(`/deals/${deal.id}`)}
                    >
                      <td className="px-4 py-2.5">
                        <Link
                          className="flex items-center gap-2 font-medium whitespace-nowrap"
                          to={`/deals/${deal.id}`}
                        >
                          <ChannelIcon channel={deal.contactChannel} />
                          {deal.brandName}
                        </Link>
                      </td>
                      <td className="max-w-0 px-4 py-2.5">
                        <span className="block truncate text-muted">{deal.pauseReason || '—'}</span>
                      </td>
                      <td className="hidden px-4 py-2.5 md:table-cell">
                        <StatusChip status={deal.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right text-xs whitespace-nowrap text-muted">
                        {relativeTime(deal.lastContactAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          {/* ---------- Pipeline at a glance ---------- */}
          <Section
            action={
              <Link
                className="flex items-center gap-1 text-xs font-medium text-accent-ink hover:underline"
                to="/pipeline"
              >
                Open board <ArrowRight className="size-3" />
              </Link>
            }
            className="xl:col-span-4"
            count={deals.length}
            title="Pipeline"
          >
            <ul className="flex flex-col py-1">
              {stages.map((s) => (
                <li key={s.stage} className="flex items-center gap-3 px-4 py-1.5 text-sm">
                  <span className={`size-2 shrink-0 ${STATUS_BAR[s.stage]}`} />
                  <span className="w-28 shrink-0 truncate">{s.stage}</span>
                  <div className="h-1.5 flex-1 bg-default">
                    <div
                      className="h-full bg-foreground/70"
                      style={{ width: `${(s.count / maxStage) * 100}%` }}
                    />
                  </div>
                  <span className="w-5 text-right text-xs tabular-nums">{s.count}</span>
                  <span className="w-14 text-right text-xs text-muted tabular-nums">
                    {s.value ? formatMoneyShort(s.value) : '—'}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
          <Section
            className="xl:col-span-7"
            count={awaitingReply.length}
            title="Brand spoke last"
            description="Live deals where the brand sent the most recent message, best leads first."
          >
            {awaitingReply.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">Every brand has a reply.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted">
                    <th className="px-4 py-2 font-medium">Brand</th>
                    <th className="px-4 py-2 font-medium">Score</th>
                    <th className="hidden px-4 py-2 font-medium md:table-cell">Stage</th>
                    <th className="px-4 py-2 text-right font-medium">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {awaitingReply.map((deal) => (
                    <tr
                      key={deal.id}
                      className="cursor-pointer border-b border-separator last:border-0 hover:bg-surface-tertiary"
                      onClick={() => navigate(`/deals/${deal.id}`)}
                    >
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-2 font-medium whitespace-nowrap">
                          <ChannelIcon channel={deal.contactChannel} />
                          {deal.brandName}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">{deal.leadScore || '—'}</td>
                      <td className="hidden px-4 py-2.5 md:table-cell">
                        <StatusChip status={deal.status} />
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatMoneyShort(deal.ourOffer || deal.proposedBudget)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          <Section
            action={
              <Link className="text-xs font-medium text-accent-ink hover:underline" to="/chat-log">
                Full chat log
              </Link>
            }
            className="xl:col-span-5"
            title="Latest messages"
          >
            <ul>
              {recentActivity.map(({ msg, deal }) => (
                <li key={msg.id} className="border-b border-separator last:border-0">
                  <Link
                    className="flex gap-3 px-4 py-2.5 hover:bg-surface-tertiary"
                    to={`/deals/${deal.id}`}
                  >
                    <ChannelIcon channel={deal.contactChannel} className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium">{deal.brandName}</span>
                        <span className="shrink-0 text-[11px] text-muted">
                          {formatTimestamp(msg.sentAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {msg.sender === 'brand' ? '' : 'You: '}
                        {msg.messageText}
                      </p>
                    </div>
                    {msg.sender !== 'brand' && (
                      <div className="shrink-0">
                        <SourceBadge source={msg.source} />
                      </div>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      </PageBody>
    </>
  )
}

function Metric({
  label,
  value,
  tone,
  children,
}: {
  label: string
  value: string | number
  tone?: 'warning'
  children: React.ReactNode
}) {
  return (
    <div className="border-border px-4 py-3 not-last:border-r max-sm:nth-2:border-r-0 max-sm:nth-[-n+2]:border-b">
      <dt className="text-xs text-muted">{label}</dt>
      <dd
        className={`mt-1 text-xl font-semibold tracking-tight tabular-nums ${
          tone === 'warning' ? 'text-warning-ink' : ''
        }`}
      >
        {value}
      </dd>
      <dd className="mt-0.5 text-xs text-muted">{children}</dd>
    </div>
  )
}
