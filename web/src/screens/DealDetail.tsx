import {
  Button,
  Checkbox,
  Dropdown,
  Input,
  Label,
  Switch,
  TextArea,
  TextField,
} from '@heroui/react'
import { ArrowLeft, ChevronDown, Send, Sparkles, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageBody } from '../components/AppShell'
import { ChannelIcon } from '../components/ChannelIcon'
import {
  AiModeIndicator,
  LeadScoreChip,
  ManualChannelChip,
  SourceBadge,
  StatusChip,
} from '../components/Indicators'
import { formatMoney, formatTimestamp, relativeTime } from '../lib/format'
import { requestAiDraft, sendManualReply } from '../lib/n8n'
import { canAutoReply, CHANNEL_LABEL, isAutomatedChannel, PIPELINE_STAGES } from '../lib/statuses'
import { useAppData } from '../store/AppDataContext'

const SENDER_LABEL = {
  brand: 'Brand',
  ai: 'AI Assistant',
  manager: 'You',
} as const

/**
 * Conversation in the centre, deal properties in a rail on the right. The chat
 * is what the manager actually works in, so it gets the space; the composer is
 * pinned under it, where a reply naturally goes.
 */
export function DealDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { deals, messages, setDealStatus, setDealOffers, resumeAi, addManualMessage } = useAppData()

  const deal = deals.find((d) => d.id === id)

  const thread = useMemo(
    () =>
      messages
        .filter((m) => m.dealId === id)
        .sort((a, b) => a.sentAt.localeCompare(b.sentAt)),
    [messages, id],
  )

  const [note, setNote] = useState('')
  const [reply, setReply] = useState('')
  const [replySent, setReplySent] = useState<string | null>(null)
  const [replyError, setReplyError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'send' | 'draft' | null>(null)
  const [resumeAfterSend, setResumeAfterSend] = useState(false)

  if (!deal) {
    return (
      <PageBody className="pt-8">
        <p className="text-sm text-muted">
          Deal not found.{' '}
          <Link className="text-accent-ink" to="/pipeline">
            Back to pipeline
          </Link>
        </p>
      </PageBody>
    )
  }

  /*
   * The whole screen branches on this. On a manual-only channel the AI has no
   * part in the conversation, so every AI affordance is withheld rather than
   * merely disabled. `automated` is derived from the channel, never from aiMode,
   * so a stale or mismatched aiMode can't leak AI UI onto a manual deal.
   */
  const automated = isAutomatedChannel(deal.contactChannel)
  const paused = automated && deal.aiMode === 'paused_for_human'
  const lastBrandMessage = [...thread].reverse().find((m) => m.sender === 'brand')

  const commitOffers = (our: number, counter: number) => setDealOffers(deal.id, our, counter)
  const parseAmount = (raw: string) => Number(raw.replace(/\D/g, '')) || 0

  const sendNote = () => {
    addManualMessage(deal.id, note)
    setNote('')
  }

  // Only WhatsApp replies go out through n8n. Email replies are sent from Gmail
  // by hand, so here they are only logged.
  const viaWhatsApp = canAutoReply(deal.contactChannel)

  const sendReply = async () => {
    const text = reply.trim()
    if (!text) return
    setReplyError(null)
    setReplySent(null)
    if (!viaWhatsApp) {
      addManualMessage(deal.id, text)
      setReply('')
      setReplySent('Reply logged to the conversation.')
      return
    }
    setBusy('send')
    const r = await sendManualReply(deal.id, text, resumeAfterSend)
    setBusy(null)
    if (!r.ok) {
      setReplyError(r.error)
      return
    }
    // n8n saved the message and updated the deal; realtime brings both in.
    setReply('')
    setReplySent('Sent to WhatsApp.')
  }

  const draftReply = async () => {
    setReplyError(null)
    setReplySent(null)
    setBusy('draft')
    const r = await requestAiDraft(deal.id)
    setBusy(null)
    if (!r.ok) {
      setReplyError(r.error)
      return
    }
    setReply(r.draft)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* ---- Header ---- */}
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3 border-b border-border px-8 pt-5 pb-4">
        <div>
          <button
            className="mb-2 flex items-center gap-1 text-xs text-muted transition-colors hover:text-foreground"
            onClick={() => navigate('/pipeline')}
            type="button"
          >
            <ArrowLeft className="size-3" />
            Pipeline
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <ChannelIcon channel={deal.contactChannel} className="size-4" />
            <h1 className="text-xl font-semibold tracking-tight">{deal.brandName}</h1>
            <StatusChip status={deal.status} />
            {automated ? <AiModeIndicator paused={paused} /> : <ManualChannelChip />}
          </div>
        </div>

        {/* The Button is a direct child: Dropdown.Trigger would render its own
            <button> and nest one inside the other. */}
        <Dropdown>
          <Button aria-label="Change deal status" size="sm" variant="secondary">
            Change status
            <ChevronDown className="size-3.5" />
          </Button>
          <Dropdown.Popover className="min-w-48" placement="bottom end">
            <Dropdown.Menu
              onAction={(key) => setDealStatus(deal.id, key as typeof deal.status)}
              selectedKeys={[deal.status]}
              selectionMode="single"
            >
              {PIPELINE_STAGES.map((stage) => (
                <Dropdown.Item key={stage} id={stage} textValue={stage}>
                  <Dropdown.ItemIndicator />
                  <Label>{stage}</Label>
                </Dropdown.Item>
              ))}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>
      </div>

      {/* Below lg the rail stacks under the conversation, so this column scrolls
          as a whole; otherwise the rail would sit on top of the composer. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* ---- Conversation ---- */}
        <section className="flex min-w-0 shrink-0 flex-col lg:min-h-0 lg:flex-1 lg:shrink">
          <div className="shrink-0 border-b border-separator px-8 py-2.5 text-xs text-muted">
            {thread.length} {thread.length === 1 ? 'message' : 'messages'} via{' '}
            {CHANNEL_LABEL[deal.contactChannel]}
            {!automated && ' · logged manually'}
          </div>

          <div className="flex min-h-64 flex-1 flex-col gap-3 overflow-y-auto px-8 py-5">
            {thread.length === 0 && (
              <p className="py-10 text-center text-sm text-muted">No messages yet.</p>
            )}
            {thread.map((m) => {
              const inbound = m.sender === 'brand'
              return (
                <div
                  key={m.id}
                  className={`flex max-w-[78%] flex-col gap-1 ${
                    inbound ? 'self-start' : 'items-end self-end'
                  }`}
                >
                  <div className="flex items-center gap-2 text-[11px] text-muted">
                    <span className="font-medium text-foreground">
                      {inbound ? deal.brandName : SENDER_LABEL[m.sender]}
                    </span>
                    {!inbound && <SourceBadge source={m.source} />}
                    <span>{formatTimestamp(m.sentAt)}</span>
                  </div>
                  <p
                    className={`border px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap ${
                      inbound ? 'border-border bg-surface' : 'border-accent/15 bg-accent/[0.06]'
                    }`}
                  >
                    {m.messageText}
                  </p>
                </div>
              )
            })}
          </div>

          {/* ---- Composer, pinned under the thread ---- */}
          <div className="shrink-0 border-t border-border bg-surface-tertiary px-8 py-4">
            {paused ? (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-start gap-2 text-sm">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning-ink" />
                  <p>
                    <span className="font-medium text-warning-ink">
                      AI paused. Your turn to reply.
                    </span>
                    {deal.pauseReason && <span className="text-muted"> {deal.pauseReason}</span>}
                  </p>
                </div>
                <TextArea
                  aria-label="Your reply"
                  fullWidth
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write your reply to the brand…"
                  rows={3}
                  value={reply}
                  variant="secondary"
                />
                <div className="flex flex-wrap items-center gap-3">
                  {viaWhatsApp ? (
                    <Checkbox
                      isSelected={resumeAfterSend}
                      onChange={setResumeAfterSend}
                      variant="secondary"
                    >
                      <Checkbox.Content className="text-xs">
                        <Checkbox.Control>
                          <Checkbox.Indicator />
                        </Checkbox.Control>
                        Hand back to AI after sending
                      </Checkbox.Content>
                    </Checkbox>
                  ) : (
                    <p className="text-[11px] text-muted">
                      Email isn't sent from here: copy the reply into Gmail, then log it.
                    </p>
                  )}
                  <div className="ml-auto flex gap-2">
                    <Button
                      isDisabled={busy !== null}
                      isPending={busy === 'draft'}
                      onPress={draftReply}
                      size="sm"
                      variant="secondary"
                    >
                      <Sparkles className="size-3.5" />
                      {busy === 'draft' ? 'Drafting…' : 'AI Draft'}
                    </Button>
                    <Button
                      isDisabled={!reply.trim() || busy !== null}
                      isPending={busy === 'send'}
                      onPress={sendReply}
                      size="sm"
                    >
                      <Send className="size-3.5" />
                      {viaWhatsApp
                        ? busy === 'send'
                          ? 'Sending…'
                          : 'Send via WhatsApp'
                        : 'Log Reply'}
                    </Button>
                  </div>
                </div>
                {replyError && (
                  <p className="text-[11px] text-danger-ink" role="alert">
                    {replyError}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <TextField
                  aria-label="Add a manual note"
                  className="flex-1"
                  fullWidth
                  onChange={setNote}
                  value={note}
                  variant="secondary"
                >
                  <Input
                    placeholder={
                      automated
                        ? 'Log what you told the brand off-platform…'
                        : 'Log what was said on this channel…'
                    }
                  />
                </TextField>
                <Button isDisabled={!note.trim()} onPress={sendNote} size="sm" variant="secondary">
                  Add note
                </Button>
              </div>
            )}
            {replySent && <p className="mt-2 text-[11px] text-success-ink">{replySent}</p>}
          </div>
        </section>

        {/* ---- Properties rail ---- */}
        <aside className="flex shrink-0 flex-col gap-6 overflow-y-auto border-t border-border px-6 py-5 lg:w-80 lg:border-t-0 lg:border-l">
          <RailSection title="Deal">
            <InfoRow label="Channel" value={CHANNEL_LABEL[deal.contactChannel]} />
            <InfoRow label="Stage" value={deal.status} />
            <InfoRow label="Lead score" value={<LeadScoreChip score={deal.leadScore} />} />
            <InfoRow
              label="Proposed budget"
              value={<span className="tabular-nums">{formatMoney(deal.proposedBudget)}</span>}
            />
            <InfoRow label="Last contact" value={relativeTime(deal.lastContactAt)} />
          </RailSection>

          <RailSection title="Offers">
            <TextField
              fullWidth
              onChange={(v) => commitOffers(parseAmount(v), deal.brandCounterOffer)}
              value={String(deal.ourOffer)}
              variant="secondary"
            >
              <Label className="text-xs">Our offer</Label>
              <Input inputMode="numeric" />
            </TextField>
            <TextField
              fullWidth
              onChange={(v) => commitOffers(deal.ourOffer, parseAmount(v))}
              value={String(deal.brandCounterOffer)}
              variant="secondary"
            >
              <Label className="text-xs">Brand counter-offer</Label>
              <Input inputMode="numeric" />
            </TextField>
          </RailSection>

          {automated && (
            <RailSection title="AI">
              <InfoRow label="Mode" value={paused ? 'Paused for you' : 'Replying automatically'} />
              {paused && lastBrandMessage && (
                <InfoRow label="Brand last wrote" value={relativeTime(lastBrandMessage.sentAt)} />
              )}
              {deal.aiSummary && (
                <div>
                  <div className="mb-1 flex items-center gap-1.5 text-xs text-muted">
                    <Sparkles className="size-3" />
                    Summary
                  </div>
                  <p className="text-xs leading-relaxed">{deal.aiSummary}</p>
                </div>
              )}
              {paused && canAutoReply(deal.contactChannel) && (
                <div className="border-t border-separator pt-3">
                  <Switch isSelected={false} onChange={() => resumeAi(deal.id)}>
                    <Switch.Control>
                      <Switch.Thumb />
                    </Switch.Control>
                    <Switch.Content>
                      <Label className="text-xs">Resume AI auto-reply</Label>
                    </Switch.Content>
                  </Switch>
                  <p className="mt-1 text-[11px] text-muted">Hands the conversation back to the AI.</p>
                </div>
              )}
            </RailSection>
          )}
        </aside>
      </div>
    </div>
  )
}

function RailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <h2 className="text-xs font-semibold">{title}</h2>
      {children}
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-muted">{label}</span>
      <span className="text-right text-xs font-medium">{value}</span>
    </div>
  )
}
