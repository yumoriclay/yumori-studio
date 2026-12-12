/** Pure analytics maths — no database, easy to test. Missing numbers stay missing (never 0). */
import { addDays, dayKey, parseDay } from '../content/store'
import type { PlanType } from '../content/types'
import type { FollowerSnapshot, PostMetric, PostResult } from './types'

export const INTERACTIONS: PostMetric[] = ['likes', 'comments', 'saves', 'shares']

const n = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Likes + comments + saves + shares; null when none of them was recorded. */
export function interactions(p: PostResult): number | null {
  const vals = INTERACTIONS.map((k) => n(p.metrics[k]))
  return vals.some((v) => v != null) ? vals.reduce<number>((s, v) => s + (v ?? 0), 0) : null
}

/** Engagement rate by reach, in percent: interactions ÷ reach × 100. */
export function engagementRate(p: PostResult): number | null {
  const reach = n(p.metrics.reach)
  const i = interactions(p)
  return reach && reach > 0 && i != null ? (i / reach) * 100 : null
}

/** Sum of a metric across posts that recorded it (null if none did). */
export function sum(posts: PostResult[], m: PostMetric): number | null {
  const vals = posts.map((p) => n(p.metrics[m])).filter((v): v is number => v != null)
  return vals.length ? vals.reduce((a, b) => a + b, 0) : null
}

/** Pooled engagement rate: total interactions ÷ total reach, over posts that have both. */
export function pooledEngagement(posts: PostResult[]): number | null {
  let i = 0, r = 0
  for (const p of posts) {
    const reach = n(p.metrics.reach), inter = interactions(p)
    if (reach && reach > 0 && inter != null) { i += inter; r += reach }
  }
  return r > 0 ? (i / r) * 100 : null
}

/* ───────────── Periods ───────────── */

export type PeriodId = '7d' | '30d' | '90d' | 'month' | 'last-month' | 'all'
export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: '7d', label: 'Last 7 days' }, { id: '30d', label: 'Last 30 days' }, { id: '90d', label: 'Last 90 days' },
  { id: 'month', label: 'This month' }, { id: 'last-month', label: 'Last month' }, { id: 'all', label: 'All time' },
]

/** Inclusive [from, to] day keys; from = null means no lower bound. */
export function periodRange(id: PeriodId, today: string): { from: string | null; to: string } {
  const t = parseDay(today)
  switch (id) {
    case '7d': return { from: addDays(today, -6), to: today }
    case '30d': return { from: addDays(today, -29), to: today }
    case '90d': return { from: addDays(today, -89), to: today }
    case 'month': return { from: dayKey(new Date(t.getFullYear(), t.getMonth(), 1)), to: today }
    case 'last-month': return { from: dayKey(new Date(t.getFullYear(), t.getMonth() - 1, 1)), to: dayKey(new Date(t.getFullYear(), t.getMonth(), 0)) }
    default: return { from: null, to: today }
  }
}
export const inRange = (day: string, r: { from: string | null; to: string }) => (!r.from || day >= r.from) && day <= r.to

/* ───────────── Followers ───────────── */

/** One value per day (the latest snapshot that day), oldest first. */
export function followerSeries(snaps: FollowerSnapshot[]): { date: string; followers: number }[] {
  const byDay = new Map<string, FollowerSnapshot>()
  for (const s of [...snaps].sort((a, b) => a.createdAt - b.createdAt)) byDay.set(s.date, s)
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)).map((s) => ({ date: s.date, followers: s.followers }))
}

/** Latest count in range and change from the last count before (or at the start of) the range. */
export function followerChange(series: { date: string; followers: number }[], r: { from: string | null; to: string }) {
  const upTo = series.filter((s) => s.date <= r.to)
  const latest = upTo.at(-1) ?? null
  if (!latest) return { latest: null, change: null, since: null }
  // Baseline: the last count on or before the start of the range, else the first count inside it.
  const base = r.from ? ([...series].reverse().find((s) => s.date <= r.from! && s.date !== latest.date) ?? series.find((s) => s.date >= r.from! && s.date !== latest.date) ?? null) : series[0]
  return { latest: latest.followers, change: base && base.date !== latest.date ? latest.followers - base.followers : null, since: base?.date ?? null }
}

/* ───────────── Reports ───────────── */

export interface PeriodReport {
  key: string
  label: string
  from: string
  to: string
  posts: number
  reach: number | null
  impressions: number | null
  interactions: number | null
  saves: number | null
  engagement: number | null
  followerChange: number | null
}

const mondayOf = (day: string) => addDays(day, -((parseDay(day).getDay() + 6) % 7))

export function buckets(posts: PostResult[], series: { date: string; followers: number }[], by: 'week' | 'month'): PeriodReport[] {
  const groups = new Map<string, PostResult[]>()
  const keyOf = (d: string) => (by === 'week' ? mondayOf(d) : d.slice(0, 7))
  for (const p of posts) groups.set(keyOf(p.postedOn), [...(groups.get(keyOf(p.postedOn)) ?? []), p])
  for (const s of series) if (!groups.has(keyOf(s.date))) groups.set(keyOf(s.date), [])
  return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([key, list]) => {
    const from = by === 'week' ? key : `${key}-01`
    const to = by === 'week' ? addDays(key, 6) : (() => { const d = parseDay(from); return dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)) })()
    const inter = list.map(interactions).filter((v): v is number => v != null)
    const fc = followerChange(series, { from, to })
    const label = by === 'week'
      ? `${parseDay(from).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${parseDay(to).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
      : parseDay(from).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    return {
      key, label, from, to, posts: list.length, reach: sum(list, 'reach'), impressions: sum(list, 'impressions'),
      interactions: inter.length ? inter.reduce((a, b) => a + b, 0) : null, saves: sum(list, 'saves'),
      engagement: pooledEngagement(list), followerChange: series.some((s) => s.date >= from && s.date <= to) ? fc.change : null,
    }
  })
}

export interface TypeSummary { type: PlanType; posts: number; avgReach: number | null; engagement: number | null; avgSaves: number | null }

export function byType(posts: PostResult[], types: PlanType[]): TypeSummary[] {
  return types.map((type) => {
    const list = posts.filter((p) => p.type === type)
    const reach = list.map((p) => n(p.metrics.reach)).filter((v): v is number => v != null)
    const saves = list.map((p) => n(p.metrics.saves)).filter((v): v is number => v != null)
    return {
      type, posts: list.length,
      avgReach: reach.length ? reach.reduce((a, b) => a + b, 0) / reach.length : null,
      engagement: pooledEngagement(list),
      avgSaves: saves.length ? saves.reduce((a, b) => a + b, 0) / saves.length : null,
    }
  })
}

/* ───────────── CSV ───────────── */

/** RFC 4180-style CSV parser (quotes, escaped quotes, CRLF, BOM). Detects ; or tab separators. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '')
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const sep = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0]
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((x) => x.trim() !== '')) rows.push(row)
      row = []
    } else cell += c
  }
  row.push(cell)
  if (row.some((x) => x.trim() !== '')) rows.push(row)
  return rows
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    if (v == null) return ''
    if (typeof v === 'number') return String(v)
    // Text starting with = + - @ could run as a formula in spreadsheet apps.
    const t = /^[=+\-@]/.test(v) ? `'${v}` : v
    return /[",\n\r]/.test(t) || t !== v ? `"${t.replace(/"/g, '""')}"` : t
  }
  return '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n'
}

export type ImportField = PostMetric | 'date' | 'title' | 'type' | 'permalink' | 'externalId'

/** Header words Instagram / Meta Business Suite exports use (English and Indonesian). */
const HEADER_HINTS: [ImportField, RegExp][] = [
  ['externalId', /^(post|media|content) ?id$|^id (postingan|konten)$/i],
  ['date', /publish(ed)? ?(time|date)|^date$|posted|^tanggal|waktu (publikasi|posting)/i],
  ['title', /^(description|caption|title|deskripsi|keterangan|judul)$/i],
  ['type', /^(post|media|content) ?type$|^jenis/i],
  ['permalink', /permalink|^link$|^url$|tautan/i],
  ['videoViews', /^(plays|reel plays|video views|putaran)$/i],
  ['impressions', /^(impressions|views|tayangan|impresi)$/i],
  ['reach', /^(reach|accounts reached|jangkauan)$/i],
  ['likes', /^(likes|suka|reactions)$/i],
  ['comments', /^(comments|komentar)$/i],
  ['saves', /^(saves|saved|disimpan|simpanan)$/i],
  ['shares', /^(shares|dibagikan|bagikan)$/i],
  ['profileVisits', /profile (visits|activity)|kunjungan profil/i],
  ['follows', /^(follows|new followers|pengikut baru)$/i],
]

export function guessMapping(headers: string[]): (ImportField | null)[] {
  const used = new Set<ImportField>()
  return headers.map((h) => {
    const clean = h.trim().replace(/\s+/g, ' ')
    const hit = HEADER_HINTS.find(([f, re]) => !used.has(f) && re.test(clean))
    if (!hit) return null
    used.add(hit[0])
    return hit[0]
  })
}

/** "1,234", "1.234", "1 234", "12K" → number; blanks and dashes → null. */
export function parseCount(raw: string): number | null {
  const s = raw.trim().replace(/\s/g, '')
  if (!s || /^[-–—]$/.test(s)) return null
  const k = /^([\d.,]+)\s*([kKmM])$/.exec(s)
  if (k) {
    const base = Number(k[1].replace(',', '.'))
    return Number.isFinite(base) ? Math.round(base * (/[mM]/.test(k[2]) ? 1e6 : 1e3)) : null
  }
  const digits = s.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.')
  const v = Number(digits)
  return Number.isFinite(v) ? Math.round(v) : null
}

/** Accepts ISO dates, "MM/DD/YYYY hh:mm", "DD/MM/YYYY" (when the day is > 12) → "YYYY-MM-DD". */
export function parseDate(raw: string): string | null {
  const s = raw.trim()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s)
  if (m) {
    let [a, b] = [Number(m[1]), Number(m[2])]
    const y = m[3].length === 2 ? `20${m[3]}` : m[3]
    // Meta exports use month/day; switch when the first number can't be a month.
    if (a > 12) [a, b] = [b, a]
    if (a < 1 || a > 12 || b < 1 || b > 31) return null
    return `${y}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`
  }
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : dayKey(d)
}

export function parseType(raw: string): PlanType {
  const s = raw.toLowerCase()
  if (/reel|video/.test(s)) return 'reel'
  if (/carousel|album|korsel/.test(s)) return 'carousel'
  if (/story|cerita/.test(s)) return 'story'
  return 'feed'
}
