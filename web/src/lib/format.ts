
const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

export function formatMoney(value: number, currency = 'IDR'): string {
  if (currency === 'IDR') return idr.format(value).replace(/\s/g, ' ')
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value)
}

/** Compact form for stat tiles and kanban cards: "Rp 16,0jt". */
export function formatMoneyShort(value: number, currency = 'IDR'): string {
  if (currency !== 'IDR') return formatMoney(value, currency)
  if (value === 0) return '—'
  if (value >= 1_000_000_000) return `Rp ${(value / 1_000_000_000).toFixed(1).replace('.', ',')}M`
  if (value >= 1_000_000) return `Rp ${(value / 1_000_000).toFixed(1).replace('.', ',')}jt`
  if (value >= 1_000) return `Rp ${Math.round(value / 1_000)}rb`
  return `Rp ${value}`
}

/** Relative to the current time. */
export function relativeTime(iso: string): string {
  const then = new Date(iso).getTime()
  const diffMinutes = Math.round((Date.now() - then) / 60000)

  if (diffMinutes < 1) return 'just now'
  if (diffMinutes < 60) return `${diffMinutes}m ago`

  const hours = Math.floor(diffMinutes / 60)
  if (hours < 24) return `${hours}h ago`

  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`

  const weeks = Math.floor(days / 7)
  if (weeks < 5) return `${weeks}w ago`
  return `${Math.floor(days / 30)}mo ago`
}

const dateTime = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta',
})

export function formatTimestamp(iso: string): string {
  return dateTime.format(new Date(iso))
}

const dayMonth = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
})

export function formatDate(iso: string): string {
  return dayMonth.format(new Date(`${iso}T00:00:00+07:00`))
}

export function daysSince(iso: string): number {
  const diff = Date.now() - new Date(iso).getTime()
  return Math.floor(diff / 86_400_000)
}
