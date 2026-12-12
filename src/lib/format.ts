export function formatPrice(value: number | null | undefined, currency = 'IDR'): string {
  if (value == null) return '—'
  try {
    return new Intl.NumberFormat(currency === 'IDR' ? 'id-ID' : undefined, {
      style: 'currency', currency, maximumFractionDigits: currency === 'IDR' ? 0 : 2,
    }).format(value)
  } catch {
    return `${currency} ${value}`
  }
}

export function formatDate(ts: number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(ts).toLocaleDateString('en-GB', opts)
}

export function relativeTime(ts: number): string {
  const s = Math.round((Date.now() - ts) / 1000)
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  if (d < 7) return `${d} day${d > 1 ? 's' : ''} ago`
  return formatDate(ts)
}

export function normalize(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export function formatDateTime(ts: number) {
  return new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
