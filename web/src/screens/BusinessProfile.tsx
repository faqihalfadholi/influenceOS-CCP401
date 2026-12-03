import {
  Button,
  Card,
  Input,
  Label,
  ListBox,
  Select,
  TextArea,
  TextField,
} from '@heroui/react'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { PageBody, PageHeader } from '../components/AppShell'
import { nicheCategories } from '../lib/statuses'
import { useAppData } from '../store/AppDataContext'

export function BusinessProfileScreen() {
  const { profile, saveProfile } = useAppData()
  const [form, setForm] = useState(profile)
  const [saved, setSaved] = useState(false)

  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setSaved(false)
  }

  const onSave = () => {
    saveProfile(form)
    setSaved(true)
  }

  return (
    <>
      <PageHeader
        subtitle="What the AI knows about you, and how it is allowed to speak on your behalf"
        title="Business Profile"
      />
      <PageBody>
        <Card className="mx-auto w-full max-w-2xl p-6">
          <Card.Header className="p-0">
            <Card.Title>Creator details</Card.Title>
            <Card.Description>
              Used in every automated reply the AI sends to a brand
            </Card.Description>
          </Card.Header>

          <Card.Content className="mt-5 flex flex-col gap-5 p-0">
            <TextField
              fullWidth
              onChange={(v) => update('displayName', v)}
              value={form.displayName}
              variant="secondary"
            >
              <Label>Display name</Label>
              <Input placeholder="Your public creator name" />
            </TextField>

            <div className="flex flex-col gap-1.5">
              <Label className="text-sm">Bio</Label>
              <TextArea
                aria-label="Bio"
                fullWidth
                onChange={(e) => update('bio', e.target.value)}
                rows={4}
                value={form.bio}
                variant="secondary"
              />
              <p className="text-xs text-muted">
                Audience, platforms, and follower counts the AI can quote to brands.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="text-sm">Reply tone SOP</Label>
              <TextArea
                aria-label="Reply tone SOP"
                fullWidth
                onChange={(e) => update('replyToneSop', e.target.value)}
                rows={6}
                value={form.replyToneSop}
                variant="secondary"
              />
              <p className="text-xs text-muted">
                This is the instruction that guides the AI's tone and its hard limits. Anything the
                SOP forbids causes the AI to pause the deal and hand it to you instead.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="text-sm">Niche category</Label>
              <Select
                aria-label="Niche category"
                fullWidth
                onChange={(v) => update('nicheCategory', String(v))}
                value={form.nicheCategory}
                variant="secondary"
              >
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    {nicheCategories.map((c) => (
                      <ListBox.Item key={c} id={c} textValue={c}>
                        <Label>{c}</Label>
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    ))}
                  </ListBox>
                </Select.Popover>
              </Select>
              <p className="text-xs text-muted">
                Helps the AI score how well an inbound brand fits your audience.
              </p>
            </div>
          </Card.Content>

          <Card.Footer className="mt-6 items-center justify-end gap-3 border-t border-border p-0 pt-5">
            {saved && (
              <span className="flex items-center gap-1 text-xs text-success-ink">
                <Check className="size-3.5" />
                Changes saved
              </span>
            )}
            <Button onPress={onSave} size="sm">
              Save Changes
            </Button>
          </Card.Footer>
        </Card>
      </PageBody>
    </>
  )
}
