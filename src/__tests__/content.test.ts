import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, uid } from '../db/db'
import { exportBackup, restoreBackup } from '../lib/backup'
import { deleteProduct, emptyProduct } from '../lib/products'
import { HASHTAG_LIMIT, formatTags, generateCaption, generateHashtags, parseTags } from '../content/captionKit'
import { addDays, dueReminders, monthGrid, newCampaign, newPlan, planTimestamp, plansToIcs, reminderKey, unlinkDesign, weekDays, deleteCampaign } from '../content/store'
import { CAPTION_CATEGORIES, CAPTION_LANGS, CAPTION_TONES } from '../content/types'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const product = { name: 'Strawberry Mushroom Charm', price: 'Rp 35.000', material: 'Polymer clay', color: 'Pink', size: '4 cm', short: 'a tiny forest friend for your bag.' }

describe('caption writer', () => {
  it('never leaves placeholders in any combination, with or without a product', () => {
    for (const c of CAPTION_CATEGORIES) for (const l of CAPTION_LANGS) for (const t of CAPTION_TONES) for (const p of [product, undefined, { name: 'Onigiri' }]) {
      for (const v of [0, 1, 2]) {
        const text = generateCaption({ category: c.id, lang: l.id, tone: t.id, product: p, variant: v })
        expect(text, `${c.id}/${l.id}/${t.id}`).not.toMatch(/[{}]/)
        expect(text.trim().length).toBeGreaterThan(10)
      }
    }
  })
  it('ends sentences properly when a product has no short description', () => {
    const text = generateCaption({ category: 'daily', lang: 'id', tone: 'friendly', product: { name: 'Onigiri' }, variant: 0 })
    expect(text).toContain('memperkenalkan Onigiri.')
  })
  it('uses the product details', () => {
    const text = generateCaption({ category: 'new-arrival', lang: 'en', tone: 'friendly', product, variant: 0 })
    expect(text).toContain('Strawberry Mushroom Charm')
    expect(text).toContain('Polymer clay')
    expect(text).toContain('Rp 35.000')
  })
  it('writes both languages for bilingual captions', () => {
    const text = generateCaption({ category: 'restock', lang: 'both', tone: 'cute', product, variant: 0 })
    expect(text).toMatch(/kembali|RESTOCK|tersedia/)
    expect(text).toMatch(/back|available/)
  })
  it('gives different versions', () => {
    const a = generateCaption({ category: 'daily', lang: 'id', tone: 'friendly', product, variant: 0 })
    const b = generateCaption({ category: 'daily', lang: 'id', tone: 'friendly', product, variant: 1 })
    expect(a).not.toBe(b)
  })
  it('keeps minimalist captions short and emoji-light', () => {
    const text = generateCaption({ category: 'daily', lang: 'en', tone: 'minimal', product, variant: 0 })
    expect(text.split('\n').length).toBeLessThanOrEqual(3)
  })
  it('can leave out the call to action', () => {
    const withCta = generateCaption({ category: 'promo', lang: 'en', tone: 'friendly', product, variant: 0 })
    const without = generateCaption({ category: 'promo', lang: 'en', tone: 'friendly', product, variant: 0, cta: false })
    expect(without.length).toBeLessThan(withCta.length)
  })
})

describe('hashtags', () => {
  it('parses messy input and removes duplicates', () => {
    expect(parseTags('#yumoriclay, clayart  #YumoriClay ##cute!')).toEqual(['yumoriclay', 'clayart', 'cute'])
    expect(formatTags(['a', 'b'])).toBe('#a #b')
  })
  it('suggests brand-first tags within the limit', () => {
    const tags = generateHashtags({ category: 'restock', tone: 'cute', product: { ...product, category: 'Keychains' } })
    expect(tags.length).toBe(HASHTAG_LIMIT)
    expect(tags[0]).toBe('yumoriclay')
    expect(new Set(tags).size).toBe(tags.length)
    expect(tags.every((t) => /^[a-z0-9]+$/.test(t))).toBe(true)
    expect(generateHashtags({ category: 'bts', tone: 'dreamy', count: 12 }).length).toBe(12)
  })
})

describe('calendar maths', () => {
  it('builds Monday-first month grids', () => {
    const g = monthGrid(2026, 1) // February 2026 starts on a Sunday
    expect(g[0][0]).toBe('2026-01-26')
    expect(g[0][6]).toBe('2026-02-01')
    expect(g.every((w) => w.length === 7)).toBe(true)
    expect(g.flat()).toContain('2026-02-28')
  })
  it('finds the week of a day and adds days across months', () => {
    expect(weekDays('2026-12-12')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
  })
})

describe('reminders', () => {
  it('fires once, from the reminder time until after the post time', () => {
    const p = newPlan({ title: 'Restock', date: '2026-12-12', time: '10:00', remindBefore: 60, status: 'scheduled' })
    const at = planTimestamp(p)!
    expect(dueReminders([p], at - 61 * 60_000)).toHaveLength(0)
    expect(dueReminders([p], at - 59 * 60_000)).toHaveLength(1)
    expect(dueReminders([{ ...p, remindedFor: reminderKey(p) }], at)).toHaveLength(0)
    // Moving the post re-arms it.
    expect(dueReminders([{ ...p, remindedFor: reminderKey(p), time: '11:00' }], at + 30 * 60_000)).toHaveLength(1)
    expect(dueReminders([{ ...p, status: 'published' }], at)).toHaveLength(0)
    expect(dueReminders([{ ...p, remindBefore: null }], at)).toHaveLength(0)
  })
  it('writes a valid calendar file with alarms', () => {
    const ics = plansToIcs([
      newPlan({ title: 'Sakura drop; part 1, the start', date: '2026-12-20', time: '19:30', remindBefore: 15, caption: 'Line one\nLine two' }),
      newPlan({ title: 'All-day', date: '2026-12-21' }),
      newPlan({ title: 'No date' }),
    ], () => 'Feed Post')
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(ics).toContain('DTSTART:20261220T193000')
    expect(ics).toContain('DTSTART;VALUE=DATE:20261221')
    expect(ics).toContain('TRIGGER:-PT15M')
    expect(ics).toContain('Sakura drop\\; part 1\\, the start')
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true)
  })
})

describe('links between plans and other work', () => {
  it('keeps plans but clears links when a design, product or campaign is deleted', async () => {
    const pr = { ...emptyProduct(), name: 'Onigiri', sku: 'Y-1' }
    await db.products.add(pr)
    const camp = newCampaign({ name: 'Sakura' })
    await db.campaigns.add(camp)
    const plan = newPlan({ title: 'Post', designId: 'd1', productId: pr.id, campaignId: camp.id })
    await db.plans.add(plan)
    await db.captions.add({ id: uid(), title: 'c', category: 'daily', lang: 'id', tone: 'cute', text: 'x', hashtags: '', favorite: false, productId: pr.id, createdAt: 0, updatedAt: 0 })
    await unlinkDesign('d1')
    await deleteProduct(pr)
    await deleteCampaign(camp.id)
    const after = (await db.plans.get(plan.id))!
    expect(after).toMatchObject({ designId: null, productId: null, campaignId: null, title: 'Post' })
    expect((await db.captions.toArray())[0].productId).toBeNull()
  })
  it('backs up and restores captions, hashtag groups, campaigns and plans', async () => {
    await db.captions.add({ id: uid(), title: 'Hello', category: 'daily', lang: 'both', tone: 'dreamy', text: 'Halo', hashtags: '#yumoriclay', favorite: true, productId: null, createdAt: 1, updatedAt: 1 })
    await db.hashtagGroups.add({ id: uid(), name: 'Brand', tags: ['yumoriclay'], createdAt: 1 })
    const camp = newCampaign({ name: 'Sakura' })
    await db.campaigns.add(camp)
    await db.plans.add(newPlan({ title: 'Plan', date: '2026-12-24', campaignId: camp.id }))
    const zip = await exportBackup()
    await Promise.all(db.tables.map((t) => t.clear()))
    await restoreBackup(zip)
    expect(await db.captions.count()).toBe(1)
    expect(await db.hashtagGroups.count()).toBe(1)
    expect((await db.plans.toArray())[0]).toMatchObject({ title: 'Plan', campaignId: camp.id })
    expect((await db.campaigns.toArray())[0].name).toBe('Sakura')
  })
})
