import { db, uid } from '../db/db'
import type { ID, Product } from '../db/types'
import { formatPrice } from '../lib/format'
import type { CaptionProduct } from './captionKit'
import type { Campaign, Caption, ContentPlan, HashtagGroup, PlanStatus, PlanType } from './types'

/* ───────────── Dates (local calendar days as "YYYY-MM-DD") ───────────── */

const pad = (n: number) => String(n).padStart(2, '0')
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayKey = () => dayKey(new Date())
export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function addDays(key: string, n: number): string {
  const d = parseDay(key)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}
/** Local timestamp of a plan's date + time (09:00 when no time is set). */
export function planTimestamp(p: Pick<ContentPlan, 'date' | 'time'>): number | null {
  if (!p.date) return null
  const d = parseDay(p.date)
  const [h, m] = (p.time ?? '09:00').split(':').map(Number)
  d.setHours(h, m, 0, 0)
  return d.getTime()
}
/** Monday-first weeks covering the month: 5 or 6 rows of 7 day keys. */
export function monthGrid(year: number, month: number): string[][] {
  const first = new Date(year, month, 1)
  const start = new Date(first)
  start.setDate(1 - ((first.getDay() + 6) % 7))
  const weeks: string[][] = []
  const cur = new Date(start)
  do {
    const w: string[] = []
    for (let i = 0; i < 7; i++) { w.push(dayKey(cur)); cur.setDate(cur.getDate() + 1) }
    weeks.push(w)
  } while (cur.getMonth() === month)
  return weeks
}
export function weekDays(anchor: string): string[] {
  const d = parseDay(anchor)
  const monday = addDays(anchor, -((d.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/* ───────────── Plans ───────────── */

export function newPlan(patch: Partial<ContentPlan> = {}): ContentPlan {
  const now = Date.now()
  return {
    id: uid(), title: '', type: 'feed' as PlanType, status: 'idea' as PlanStatus, date: null, time: null,
    productId: null, designId: null, videoId: null, campaignId: null, caption: '', hashtags: '', notes: '',
    remindBefore: null, remindedFor: null, createdAt: now, updatedAt: now, ...patch,
  }
}

export async function savePlan(p: ContentPlan) {
  await db.plans.put({ ...p, updatedAt: Date.now() })
}

export async function duplicatePlan(p: ContentPlan): Promise<ContentPlan> {
  const now = Date.now()
  const copy: ContentPlan = { ...structuredClone(p), id: uid(), title: `${p.title} (copy)`, status: p.status === 'published' ? 'draft' : p.status, remindedFor: null, createdAt: now, updatedAt: now }
  await db.plans.add(copy)
  return copy
}

/** Moves a plan to another day (drag and drop), keeping its time. */
export async function movePlan(id: ID, date: string | null) {
  await db.plans.update(id, { date, remindedFor: null, updatedAt: Date.now() })
}

/* ───────────── Campaigns ───────────── */

export function newCampaign(patch: Partial<Campaign> = {}): Campaign {
  const now = Date.now()
  const start = todayKey()
  return { id: uid(), name: '', start, end: addDays(start, 6), color: '#f4b6c2', goal: '', notes: '', createdAt: now, updatedAt: now, ...patch }
}

export async function deleteCampaign(id: ID) {
  await db.transaction('rw', db.campaigns, db.plans, async () => {
    await db.campaigns.delete(id)
    await db.plans.where('campaignId').equals(id).modify({ campaignId: null })
  })
}

/* ───────────── Captions & hashtags ───────────── */

export function newCaption(patch: Partial<Caption> = {}): Caption {
  const now = Date.now()
  return { id: uid(), title: '', category: 'daily', lang: 'id', tone: 'friendly', text: '', hashtags: '', favorite: false, productId: null, createdAt: now, updatedAt: now, ...patch }
}

export async function saveHashtagGroup(g: Omit<HashtagGroup, 'id' | 'createdAt'> & { id?: ID }) {
  const row: HashtagGroup = { id: g.id ?? uid(), name: g.name, tags: g.tags, createdAt: Date.now() }
  if (g.id) { const cur = await db.hashtagGroups.get(g.id); if (cur) row.createdAt = cur.createdAt }
  await db.hashtagGroups.put(row)
  return row
}

/** Product fields the caption writer can use (copied, never linked back). */
export function captionProduct(p: Product | undefined | null, currency: string, categoryName?: string): CaptionProduct | undefined {
  if (!p) return undefined
  return {
    name: p.name, price: p.price != null ? formatPrice(p.price, currency) : undefined, material: p.material,
    color: p.color, size: p.size, short: p.shortDescription, category: categoryName,
  }
}

/* ───────────── Keeping links tidy when things are deleted ───────────── */

export async function unlinkDesign(id: ID) {
  await db.plans.where('designId').equals(id).modify({ designId: null })
}
export async function unlinkVideo(id: ID) {
  await db.plans.where('videoId').equals(id).modify({ videoId: null })
}
export async function unlinkProduct(id: ID) {
  await db.plans.where('productId').equals(id).modify({ productId: null })
  await db.captions.where('productId').equals(id).modify({ productId: null })
}

/* ───────────── Reminders ───────────── */

/** "date time" the reminder belongs to, so moving a plan re-arms it. */
export const reminderKey = (p: ContentPlan) => `${p.date} ${p.time ?? ''}`

/** Plans whose reminder time has come (and that aren't done yet). */
export function dueReminders(plans: ContentPlan[], now = Date.now()): ContentPlan[] {
  return plans.filter((p) => {
    if (p.remindBefore == null || p.status === 'published') return false
    const at = planTimestamp(p)
    if (at == null) return false
    const fire = at - p.remindBefore * 60_000
    // Fire from the reminder time until 12 h after the planned time; never twice for the same slot.
    return now >= fire && now <= at + 12 * 3600_000 && p.remindedFor !== reminderKey(p)
  })
}

/* ───────────── Calendar file (.ics) ───────────── */

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (m) => `\\${m}`)
const icsDate = (key: string) => key.replace(/-/g, '')
const icsLocal = (ts: number) => { const d = new Date(ts); return `${dayKey(d).replace(/-/g, '')}T${pad(d.getHours())}${pad(d.getMinutes())}00` }
const icsUtc = (ts: number) => new Date(ts).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** Folds lines longer than 75 octets as RFC 5545 requires. */
function fold(line: string): string {
  const out: string[] = []
  let cur = ''
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) { out.push(cur); cur = ' ' + ch } else cur += ch
  }
  return [...out, cur].join('\r\n')
}

export function plansToIcs(plans: ContentPlan[], typeLabel: (t: PlanType) => string): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//YUMORI STUDIO//Content Planner//EN', 'CALSCALE:GREGORIAN']
  for (const p of plans) {
    if (!p.date) continue
    const start = planTimestamp(p)!
    lines.push('BEGIN:VEVENT', `UID:${p.id}@yumori-studio`, `DTSTAMP:${icsUtc(Date.now())}`)
    if (p.time) lines.push(`DTSTART:${icsLocal(start)}`, `DTEND:${icsLocal(start + 30 * 60_000)}`)
    else lines.push(`DTSTART;VALUE=DATE:${icsDate(p.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(p.date, 1))}`)
    lines.push(`SUMMARY:${icsText(`[${typeLabel(p.type)}] ${p.title || 'Untitled post'}`)}`)
    const desc = [p.caption, p.hashtags, p.notes && `Notes: ${p.notes}`].filter(Boolean).join('\n\n')
    if (desc) lines.push(`DESCRIPTION:${icsText(desc)}`)
    if (p.remindBefore != null) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(p.title || 'Post reminder')}`, `TRIGGER:-PT${p.remindBefore}M`, 'END:VALARM')
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
