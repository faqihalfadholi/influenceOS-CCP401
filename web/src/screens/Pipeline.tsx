import {
  Button,
  Chip,
  Input,
  Label,
  ListBox,
  Modal,
  Select,
  TextArea,
  TextField,
} from '@heroui/react'
import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PageHeader } from '../components/AppShell'
import { DealCard } from '../components/DealCard'
import type { ContactChannel, DealStatus } from '../data/types'
import { formatMoneyShort } from '../lib/format'
import {
  CHANNEL_LABEL,
  isAutomatedChannel,
  PIPELINE_STAGES,
  STATUS_BAR,
} from '../lib/statuses'
import { useAppData } from '../store/AppDataContext'

const CHANNEL_OPTIONS: ContactChannel[] = [
  'whatsapp',
  'email',
  'instagram',
  'linkedin',
  'slack',
  'other',
]

export function Pipeline() {
  const { deals, addDeal } = useAppData()
  const pausedCount = deals.filter(
    (d) => isAutomatedChannel(d.contactChannel) && d.aiMode === 'paused_for_human',
  ).length

  const [brandName, setBrandName] = useState('')
  const [channel, setChannel] = useState<ContactChannel>('whatsapp')
  const [stage, setStage] = useState<DealStatus>('New Inquiry')
  const [firstNote, setFirstNote] = useState('')

  const resetForm = () => {
    setBrandName('')
    setChannel('whatsapp')
    setStage('New Inquiry')
    setFirstNote('')
  }

  const submitDeal = () => {
    if (!brandName.trim()) return
    addDeal({ brandName, contactChannel: channel, status: stage, firstNote })
    resetForm()
  }

  /*
   * 8 stages don't fit one viewport on any real screen, and that's normal —
   * Pipedrive, HubSpot, and Twenty CRM all handle this with horizontal scroll
   * rather than shrinking columns to fit. What was actually broken here wasn't
   * the scrolling, it was that the leftover column landed at a random, ugly
   * offset. `snap-x` fixes that by always resting on a full column boundary,
   * and the edge fades below replace the "randomly cut off" look with a
   * deliberate "there's more, keep scrolling" cue — shown only while there
   * really is more in that direction.
   */
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const update = () => {
      setCanScrollLeft(el.scrollLeft > 4)
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      el.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [deals])

  return (
    <>
      <PageHeader
        actions={
          <>
            {pausedCount > 0 && (
              <Chip color="warning" size="sm" variant="soft">
                {pausedCount} need a reply
              </Chip>
            )}

            {/* Same shape as the Rate Card modal: Button is a direct child of
                Modal, and the footer buttons close via slot="close". */}
            <Modal>
              <Button size="sm">
                <Plus className="size-3.5" />
                New Deal
              </Button>
              <Modal.Backdrop>
                <Modal.Container placement="center" size="sm">
                  <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                      <Modal.Heading>Log a new deal</Modal.Heading>
                      <p className="mt-1.5 text-sm text-muted">
                        For conversations that reached you outside the automated inbox.
                      </p>
                    </Modal.Header>
                    <Modal.Body className="flex flex-col gap-4 p-6">
                      <TextField
                        fullWidth
                        onChange={setBrandName}
                        value={brandName}
                        variant="secondary"
                      >
                        <Label>Brand name</Label>
                        <Input placeholder="e.g. Meridian Coffee Roasters" />
                      </TextField>

                      <div className="flex flex-col gap-1.5">
                        <Label className="text-sm">Contact channel</Label>
                        <Select
                          aria-label="Contact channel"
                          fullWidth
                          onChange={(v) => setChannel(String(v) as ContactChannel)}
                          value={channel}
                          variant="secondary"
                        >
                          <Select.Trigger>
                            <Select.Value />
                            <Select.Indicator />
                          </Select.Trigger>
                          <Select.Popover>
                            <ListBox>
                              {CHANNEL_OPTIONS.map((c) => (
                                <ListBox.Item key={c} id={c} textValue={CHANNEL_LABEL[c]}>
                                  <Label>{CHANNEL_LABEL[c]}</Label>
                                  <ListBox.ItemIndicator />
                                </ListBox.Item>
                              ))}
                            </ListBox>
                          </Select.Popover>
                        </Select>
                        <p className="text-[11px] text-muted">
                          {isAutomatedChannel(channel)
                            ? 'The AI monitors this channel and will reply automatically.'
                            : 'Manual channel — the AI never replies here. You log it yourself.'}
                        </p>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <Label className="text-sm">Stage</Label>
                        <Select
                          aria-label="Stage"
                          fullWidth
                          onChange={(v) => setStage(String(v) as DealStatus)}
                          value={stage}
                          variant="secondary"
                        >
                          <Select.Trigger>
                            <Select.Value />
                            <Select.Indicator />
                          </Select.Trigger>
                          <Select.Popover>
                            <ListBox>
                              {PIPELINE_STAGES.map((s) => (
                                <ListBox.Item key={s} id={s} textValue={s}>
                                  <Label>{s}</Label>
                                  <ListBox.ItemIndicator />
                                </ListBox.Item>
                              ))}
                            </ListBox>
                          </Select.Popover>
                        </Select>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <Label className="text-sm">First note (optional)</Label>
                        <TextArea
                          aria-label="First note"
                          fullWidth
                          onChange={(e) => setFirstNote(e.target.value)}
                          placeholder="What happened so far? e.g. Reached out on IG asking about a collab…"
                          rows={3}
                          value={firstNote}
                          variant="secondary"
                        />
                      </div>
                    </Modal.Body>
                    <Modal.Footer>
                      <Button onPress={resetForm} slot="close" variant="secondary">
                        Cancel
                      </Button>
                      <Button onPress={submitDeal} slot="close">
                        Add deal
                      </Button>
                    </Modal.Footer>
                  </Modal.Dialog>
                </Modal.Container>
              </Modal.Backdrop>
            </Modal>
          </>
        }
        subtitle={`${deals.length} deals across ${PIPELINE_STAGES.length} stages`}
        title="Pipeline"
      />

      {/*
        flex-1 min-h-0 claims exactly the height AppShell's <main> has left
        after the header, instead of only being as tall as the tallest
        column's content. That's what keeps the horizontal scrollbar pinned
        to the bottom of the viewport regardless of how many cards any one
        column has — a short column just leaves empty space below it, the
        same way Trello or Linear boards behave, rather than the whole board
        shrinking upward as data changes.
      */}
      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollerRef}
          className="flex h-full snap-x snap-mandatory overflow-x-auto scroll-smooth border-t border-border"
        >
          {PIPELINE_STAGES.map((stage) => {
            const stageDeals = deals.filter((d) => d.status === stage)
            const stageValue = stageDeals.reduce(
              (sum, d) => sum + (d.ourOffer || d.proposedBudget),
              0,
            )

            return (
              <section
                key={stage}
                className="flex h-full w-64 shrink-0 snap-start flex-col border-r border-border bg-surface-tertiary"
              >
                <header className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-3 py-2.5">
                  <span className={`size-2 ${STATUS_BAR[stage]}`} />
                  <h2 className="text-xs font-semibold">{stage}</h2>
                  <span className="text-[11px] text-muted tabular-nums">{stageDeals.length}</span>
                  <span className="ml-auto text-[11px] text-muted tabular-nums">
                    {stageValue > 0 ? formatMoneyShort(stageValue) : ''}
                  </span>
                </header>

                {/* Each column scrolls its own overflow independently, so one
                    busy stage never forces every other column to scroll too. */}
                <div className="min-h-0 flex-1 overflow-y-auto">
                  <div className="flex flex-col gap-2 p-2">
                    {stageDeals.map((deal) => (
                      <DealCard key={deal.id} deal={deal} />
                    ))}
                    {stageDeals.length === 0 && (
                      <div className="px-3 py-6 text-center text-[11px] text-muted">
                        No deals
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )
          })}
        </div>

        {canScrollLeft && (
          <div className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-background to-transparent" />
        )}
        {canScrollRight && (
          <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-background to-transparent" />
        )}
      </div>
    </>
  )
}
