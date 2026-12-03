import { Button, Card } from '@heroui/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageBody, PageHeader } from '../components/AppShell'
import { useAppData } from '../store/AppDataContext'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

export function Availability() {
  const { days, toggleDay } = useAppData()

  const ref = new Date()
  const [year, setYear] = useState(ref.getFullYear())
  const [month, setMonth] = useState(ref.getMonth())

  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days])
  const todayIso = iso(ref.getFullYear(), ref.getMonth(), ref.getDate())

  /** Grid cells, Monday-first, with leading blanks for alignment. */
  const cells = useMemo(() => {
    const first = new Date(year, month, 1)
    const leading = (first.getDay() + 6) % 7
    const total = new Date(year, month + 1, 0).getDate()
    return [
      ...Array.from({ length: leading }, () => null),
      ...Array.from({ length: total }, (_, i) => i + 1),
    ]
  }, [year, month])

  const step = (delta: number) => {
    const next = new Date(year, month + delta, 1)
    setYear(next.getFullYear())
    setMonth(next.getMonth())
  }

  const monthDays = days.filter((d) => d.date.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`))
  const blockedCount = monthDays.filter((d) => !d.isAvailable).length

  return (
    <>
      <PageHeader
        subtitle="Blocked dates stop the AI from promising a posting slot it cannot keep"
        title="Availability"
      />
      <PageBody className="flex flex-col gap-4">
        <Card className="p-4">
          <Card.Header className="flex-row items-center justify-between p-0">
            <div className="flex items-center gap-2">
              <Button
                aria-label="Previous month"
                isIconOnly
                onPress={() => step(-1)}
                size="sm"
                variant="ghost"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="min-w-40 text-center text-sm font-semibold">
                {MONTHS[month]} {year}
              </span>
              <Button
                aria-label="Next month"
                isIconOnly
                onPress={() => step(1)}
                size="sm"
                variant="ghost"
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm border border-border bg-background" />
                Available
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm border border-danger/40 bg-danger/20" />
                Unavailable
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm border border-accent bg-accent/20" />
                Today
              </span>
            </div>
          </Card.Header>

          <Card.Content className="mt-4 p-0">
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((w) => (
                <div key={w} className="pb-1 text-center text-[11px] font-medium text-muted">
                  {w}
                </div>
              ))}

              {cells.map((day, i) => {
                if (day === null) return <div key={`pad-${i}`} />

                const date = iso(year, month, day)
                const entry = byDate.get(date)
                const unavailable = entry ? !entry.isAvailable : false
                const isToday = date === todayIso

                return (
                  <button
                    key={date}
                    className={[
                      'flex min-h-20 flex-col rounded-md border p-1.5 text-left transition-colors',
                      unavailable
                        ? 'border-danger/40 bg-danger/[0.12] hover:bg-danger/20'
                        : 'border-border bg-background hover:bg-default/60',
                      isToday ? 'ring-1 ring-accent' : '',
                    ].join(' ')}
                    onClick={() => toggleDay(date)}
                    type="button"
                  >
                    <span
                      className={[
                        'text-xs font-medium tabular-nums',
                        unavailable
                          ? 'text-danger-ink'
                          : isToday
                            ? 'text-accent-ink'
                            : 'text-foreground',
                      ].join(' ')}
                    >
                      {day}
                    </span>
                    {entry?.note && (
                      <span
                        className={`mt-1 line-clamp-3 text-[10px] leading-tight ${
                          unavailable ? 'text-danger-ink' : 'text-muted'
                        }`}
                      >
                        {entry.note}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </Card.Content>
        </Card>

        <Card className="p-4">
          <Card.Header className="p-0">
            <Card.Title>
              {MONTHS[month]} notes
            </Card.Title>
            <Card.Description>
              {blockedCount} blocked {blockedCount === 1 ? 'day' : 'days'} this month
            </Card.Description>
          </Card.Header>
          <Card.Content className="mt-3 flex flex-col gap-1.5 p-0">
            {monthDays.length === 0 && (
              <p className="text-xs text-muted">No notes for this month — every day is open.</p>
            )}
            {monthDays
              .slice()
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((d) => (
                <div
                  key={d.id}
                  className="flex items-center gap-2.5 rounded-md border border-border bg-background px-2.5 py-1.5"
                >
                  <span
                    className={`size-2 shrink-0 rounded-full ${
                      d.isAvailable ? 'bg-success' : 'bg-danger'
                    }`}
                  />
                  <span className="w-16 shrink-0 text-xs font-medium tabular-nums">
                    {d.date.slice(8)} {MONTHS[month].slice(0, 3)}
                  </span>
                  <span className="truncate text-xs text-muted">
                    {d.note || (d.isAvailable ? 'Available' : 'Unavailable')}
                  </span>
                </div>
              ))}
          </Card.Content>
        </Card>
      </PageBody>
    </>
  )
}
