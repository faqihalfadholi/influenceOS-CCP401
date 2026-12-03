import { Card, Chip, InputGroup, Table, TextField } from '@heroui/react'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageBody, PageHeader } from '../components/AppShell'
import { ChannelIcon } from '../components/ChannelIcon'
import { SourceBadge } from '../components/Indicators'
import type { ContactChannel, MessageSource } from '../data/types'
import { formatTimestamp } from '../lib/format'
import { CHANNEL_LABEL } from '../lib/statuses'
import { useAppData } from '../store/AppDataContext'

/** Automated channels first, then the manual-only ones. */
const CHANNELS: ContactChannel[] = ['whatsapp', 'email', 'instagram', 'linkedin', 'slack', 'other']
const SOURCES: MessageSource[] = ['auto', 'manual']

export function ChatLog() {
  const { deals, messages } = useAppData()

  const [query, setQuery] = useState('')
  const [channel, setChannel] = useState<ContactChannel | null>(null)
  const [source, setSource] = useState<MessageSource | null>(null)

  const dealById = useMemo(() => new Map(deals.map((d) => [d.id, d])), [deals])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return messages
      .map((m) => ({ message: m, deal: dealById.get(m.dealId) }))
      .filter(({ message, deal }) => {
        if (!deal) return false
        if (channel && deal.contactChannel !== channel) return false
        if (source && message.source !== source) return false
        if (
          q &&
          !message.messageText.toLowerCase().includes(q) &&
          !deal.brandName.toLowerCase().includes(q)
        ) {
          return false
        }
        return true
      })
      .sort((a, b) => b.message.sentAt.localeCompare(a.message.sentAt))
  }, [messages, dealById, query, channel, source])

  return (
    <>
      <PageHeader
        subtitle="Every message across every brand conversation, newest first"
        title="Chat Log"
      />
      <PageBody className="flex flex-col gap-4">
        <Card className="p-4">
          <Card.Content className="flex flex-col gap-3 p-0">
            <TextField
              aria-label="Search messages"
              fullWidth
              onChange={setQuery}
              value={query}
              variant="secondary"
            >
              <InputGroup>
                <InputGroup.Prefix>
                  <Search className="size-4 text-muted" />
                </InputGroup.Prefix>
                <InputGroup.Input placeholder="Search by message text or brand name…" />
              </InputGroup>
            </TextField>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-muted">Channel</span>
              <FilterChip
                active={channel === null}
                label="All"
                onSelect={() => setChannel(null)}
              />
              {CHANNELS.map((c) => (
                <FilterChip
                  key={c}
                  active={channel === c}
                  label={CHANNEL_LABEL[c]}
                  onSelect={() => setChannel(channel === c ? null : c)}
                />
              ))}

              <span className="ml-3 text-[11px] font-medium text-muted">Source</span>
              <FilterChip active={source === null} label="All" onSelect={() => setSource(null)} />
              {SOURCES.map((s) => (
                <FilterChip
                  key={s}
                  active={source === s}
                  label={s === 'auto' ? 'Auto' : 'Manual'}
                  onSelect={() => setSource(source === s ? null : s)}
                />
              ))}

              <span className="ml-auto text-[11px] text-muted tabular-nums">
                {rows.length} of {messages.length} messages
              </span>
            </div>
          </Card.Content>
        </Card>

        <Card className="p-4">
          <Card.Content className="p-0">
            <Table>
              <Table.ScrollContainer>
                <Table.Content aria-label="All chat messages">
                  <Table.Header>
                    <Table.Column>Channel</Table.Column>
                    <Table.Column isRowHeader>Brand</Table.Column>
                    <Table.Column>Message</Table.Column>
                    <Table.Column>Source</Table.Column>
                    <Table.Column>Sent</Table.Column>
                  </Table.Header>
                  <Table.Body>
                    {rows.map(({ message, deal }) => (
                      <Table.Row key={message.id}>
                        <Table.Cell>
                          <div className="flex items-center gap-1.5">
                            <ChannelIcon channel={deal!.contactChannel} />
                            <span className="text-[11px] whitespace-nowrap text-muted">
                              {CHANNEL_LABEL[deal!.contactChannel]}
                            </span>
                          </div>
                        </Table.Cell>
                        <Table.Cell>
                          <Link
                            className="text-sm font-medium whitespace-nowrap hover:text-accent-ink"
                            to={`/deals/${deal!.id}`}
                          >
                            {deal!.brandName}
                          </Link>
                        </Table.Cell>
                        <Table.Cell>
                          <span className="line-clamp-1 max-w-lg text-sm text-muted">
                            {message.sender === 'brand' ? '' : '↩ '}
                            {message.messageText}
                          </span>
                        </Table.Cell>
                        <Table.Cell>
                          {message.sender === 'brand' ? (
                            <Chip color="default" size="sm" variant="tertiary">
                              Inbound
                            </Chip>
                          ) : (
                            <SourceBadge source={message.source} />
                          )}
                        </Table.Cell>
                        <Table.Cell>
                          <span className="text-xs whitespace-nowrap text-muted">
                            {formatTimestamp(message.sentAt)}
                          </span>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>

            {rows.length === 0 && (
              <p className="py-8 text-center text-sm text-muted">
                No messages match those filters.
              </p>
            )}
          </Card.Content>
        </Card>
      </PageBody>
    </>
  )
}

function FilterChip({
  active,
  label,
  onSelect,
}: {
  active: boolean
  label: string
  onSelect: () => void
}) {
  return (
    <button className="cursor-pointer" onClick={onSelect} type="button">
      <Chip color={active ? 'accent' : 'default'} size="sm" variant={active ? 'soft' : 'tertiary'}>
        {label}
      </Chip>
    </button>
  )
}
