import {
  Button,
  Card,
  Input,
  Label,
  ListBox,
  Modal,
  Select,
  Switch,
  Table,
  TextField,
} from '@heroui/react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { PageBody, PageHeader } from '../components/AppShell'
import { currencies } from '../lib/statuses'
import { formatMoney } from '../lib/format'
import { useAppData } from '../store/AppDataContext'
import type { RateCard } from '../data/types'

export function RateCardScreen() {
  const { rates, toggleRateActive, addRate, updateRate, deleteRate } = useAppData()

  const [deliverableType, setDeliverableType] = useState('')
  const [price, setPrice] = useState('')
  const [currency, setCurrency] = useState('IDR')
  const [isOpen, setIsOpen] = useState(false)
  /** null = adding a new rate; otherwise the rate being edited. */
  const [editing, setEditing] = useState<RateCard | null>(null)

  const openAdd = () => {
    setEditing(null)
    setDeliverableType('')
    setPrice('')
    setCurrency('IDR')
    setIsOpen(true)
  }

  const openEdit = (rate: RateCard) => {
    setEditing(rate)
    setDeliverableType(rate.deliverableType)
    setPrice(String(rate.price))
    setCurrency(rate.currency)
    setIsOpen(true)
  }

  const activeCount = rates.filter((r) => r.isActive).length

  const submit = () => {
    if (!deliverableType.trim() || !price.trim()) return
    const next = {
      deliverableType: deliverableType.trim(),
      price: Number(price.replace(/\D/g, '')) || 0,
      currency,
      isActive: editing ? editing.isActive : true,
    }
    if (editing) updateRate(editing.id, next)
    else addRate(next)
    setIsOpen(false)
  }

  return (
    <>
      <PageHeader
        actions={
          <>
            <Button onPress={openAdd} size="sm">
              <Plus className="size-3.5" />
              Add Rate
            </Button>
            <Modal.Backdrop isOpen={isOpen} onOpenChange={setIsOpen}>
              <Modal.Container placement="center" size="sm">
                <Modal.Dialog>
                  <Modal.CloseTrigger />
                  <Modal.Header>
                    <Modal.Heading>{editing ? 'Edit rate' : 'Add a rate'}</Modal.Heading>
                    <p className="mt-1.5 text-sm text-muted">
                      The AI never quotes below an active rate.
                    </p>
                  </Modal.Header>
                  <Modal.Body className="flex flex-col gap-4 p-6">
                    <TextField
                      fullWidth
                      onChange={setDeliverableType}
                      value={deliverableType}
                      variant="secondary"
                    >
                      <Label>Deliverable type</Label>
                      <Input placeholder="e.g. Instagram Reels (up to 60s)" />
                    </TextField>

                    <TextField fullWidth onChange={setPrice} value={price} variant="secondary">
                      <Label>Price</Label>
                      <Input inputMode="numeric" placeholder="8500000" />
                    </TextField>

                    <div className="flex flex-col gap-1.5">
                      <Label className="text-sm">Currency</Label>
                      <Select
                        aria-label="Currency"
                        fullWidth
                        onChange={(v) => setCurrency(String(v))}
                        value={currency}
                        variant="secondary"
                      >
                        <Select.Trigger>
                          <Select.Value />
                          <Select.Indicator />
                        </Select.Trigger>
                        <Select.Popover>
                          <ListBox>
                            {currencies.map((c) => (
                              <ListBox.Item key={c} id={c} textValue={c}>
                                <Label>{c}</Label>
                                <ListBox.ItemIndicator />
                              </ListBox.Item>
                            ))}
                          </ListBox>
                        </Select.Popover>
                      </Select>
                    </div>
                  </Modal.Body>
                  <Modal.Footer>
                    <Button slot="close" variant="secondary">
                      Cancel
                    </Button>
                    <Button onPress={submit}>{editing ? 'Save changes' : 'Add rate'}</Button>
                  </Modal.Footer>
                </Modal.Dialog>
              </Modal.Container>
            </Modal.Backdrop>
          </>
        }
        subtitle={`${activeCount} of ${rates.length} rates active and quotable by the AI`}
        title="Rate Card"
      />

      <PageBody>
        <Card className="p-4">
          <Card.Content className="p-0">
            <Table>
              <Table.ScrollContainer>
                <Table.Content aria-label="Rate card">
                  <Table.Header>
                    <Table.Column isRowHeader>Deliverable</Table.Column>
                    <Table.Column>Price</Table.Column>
                    <Table.Column>Currency</Table.Column>
                    <Table.Column>Active</Table.Column>
                    <Table.Column>Actions</Table.Column>
                  </Table.Header>
                  <Table.Body>
                    {rates.map((rate) => (
                      <Table.Row key={rate.id}>
                        <Table.Cell>
                          <span
                            className={`text-sm ${rate.isActive ? 'font-medium' : 'text-muted'}`}
                          >
                            {rate.deliverableType}
                          </span>
                        </Table.Cell>
                        <Table.Cell>
                          <span
                            className={`text-sm tabular-nums ${
                              rate.isActive ? 'font-semibold' : 'text-muted'
                            }`}
                          >
                            {formatMoney(rate.price, rate.currency)}
                          </span>
                        </Table.Cell>
                        <Table.Cell>
                          <span className="text-xs text-muted">{rate.currency}</span>
                        </Table.Cell>
                        <Table.Cell>
                          {/* Switch.Content is the actual clickable/focusable
                              element (React Aria SwitchButton) — Switch itself
                              is only a context provider. Without Content here,
                              Control+Thumb render as inert decorative spans. */}
                          <Switch
                            aria-label={`Toggle ${rate.deliverableType}`}
                            isSelected={rate.isActive}
                            onChange={() => toggleRateActive(rate.id)}
                            size="sm"
                          >
                            <Switch.Content>
                              <Switch.Control>
                                <Switch.Thumb />
                              </Switch.Control>
                            </Switch.Content>
                          </Switch>
                        </Table.Cell>
                        <Table.Cell>
                          <div className="flex items-center gap-1">
                            <Button
                              aria-label={`Edit ${rate.deliverableType}`}
                              isIconOnly
                              onPress={() => openEdit(rate)}
                              size="sm"
                              variant="ghost"
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              aria-label={`Delete ${rate.deliverableType}`}
                              isIconOnly
                              onPress={() => deleteRate(rate.id)}
                              size="sm"
                              variant="ghost"
                            >
                              <Trash2 className="size-3.5 text-danger-ink" />
                            </Button>
                          </div>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          </Card.Content>
        </Card>
      </PageBody>
    </>
  )
}
