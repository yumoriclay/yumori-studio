import 'fake-indexeddb/auto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db, uid } from '../db/db'
import type { Product } from '../db/types'
import { exportBackup, restoreBackup } from '../lib/backup'
import { isMediaReferenced } from '../lib/media'
import { emptyProduct } from '../lib/products'
import { applyBrand, resolveColor } from '../design/brand'
import { newImage, newShape, newText, renumberSlides, resizePage } from '../design/elements'
import { exportScales, safeFileName, slideFileName } from '../design/editor/ExportDialog'
import { addSlide, deleteSlide, duplicateSlide, MAX_SLIDES, moveSlide } from '../design/editor/actions'
import type { Editor } from '../design/editor/useDesignEditor'
import { getFormat } from '../design/formats'
import { fitTextToHeight } from '../design/render'
import { deleteDesign, fillFromProduct, pagesFromTemplate, productChanges, productValues } from '../design/store'
import { TEMPLATES, TEMPLATE_CATEGORIES, COLLECTIONS, templatePages, templateSlideCount } from '../design/templates'
import { startDesign } from '../design/start'
import type { Design, Page, TextEl } from '../design/types'

/** Minimal canvas text measurement for Node: every glyph is half the font size wide. */
beforeAll(() => {
  const ctx = {
    font: '10px x',
    measureText(t: string) { const px = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 10); return { width: t.length * px * 0.5 } },
  }
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ getContext: () => ctx }),
    fonts: { load: async () => [] },
  }
})

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

const page = (elements: Page['elements']): Page => ({ id: uid(), background: { kind: 'solid', paint: { color: '#fff' } }, elements })

describe('template library', () => {
  it('has unique ids and covers every category in every collection set', () => {
    const ids = TEMPLATES.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const c of TEMPLATE_CATEGORIES) expect(TEMPLATES.filter((t) => t.category === c).length).toBeGreaterThanOrEqual(3)
    for (const c of COLLECTIONS) expect(TEMPLATES.some((t) => t.collection === c.id)).toBe(true)
  })
  it('builds every template with at least one photo slot or text', () => {
    for (const t of TEMPLATES) {
      for (const p of templatePages(t)) {
        expect(p.elements.length, t.id).toBeGreaterThan(1)
        expect(p.elements.some((e) => e.type === 'text' || e.type === 'image'), t.id).toBe(true)
      }
    }
  })
})

describe('stories, reel covers & carousels', () => {
  it('keeps the text of vertical templates clear of Instagram\'s buttons', () => {
    const outside: string[] = []
    for (const t of TEMPLATES.filter((t) => t.formats[0] === 'story' || t.formats[0] === 'reel-cover')) {
      const safe = getFormat(t.formats[0])!.safe!
      for (const e of templatePages(t)[0].elements) {
        if (e.type !== 'text') continue
        if (e.y < safe.top - 8 || e.y + e.h > 1920 - safe.bottom + 8 || e.x < safe.left - 8 || e.x + e.w > 1080 - safe.right + 8)
          outside.push(`${t.id} “${e.text.slice(0, 20)}” x${e.x} y${e.y} w${e.w} h${Math.round(e.h)}`)
      }
    }
    expect(outside).toEqual([])
  })
  it('builds every slide of a carousel template, in the chosen format', async () => {
    const carousels = TEMPLATES.filter((t) => t.kind === 'carousel')
    expect(carousels.length).toBeGreaterThanOrEqual(5)
    for (const t of carousels) {
      const n = templateSlideCount(t)
      expect(n, t.id).toBeGreaterThanOrEqual(3)
      expect(n, t.id).toBeLessThanOrEqual(MAX_SLIDES)
      const built = await pagesFromTemplate(t, 'feed-square')
      expect([built.pages.length, built.width, built.height]).toEqual([n, 1080, 1080])
      expect(new Set(built.pages.map((p) => p.id)).size).toBe(n)
    }
  })
  it('starts blank carousels with the requested number of slides (max 20)', async () => {
    const a = await db.designs.get(await startDesign({ formatId: 'feed-portrait', slides: 6 }))
    const b = await db.designs.get(await startDesign({ formatId: 'feed-portrait', slides: 99 }))
    expect(a!.pages.length).toBe(6)
    expect(b!.pages.length).toBe(20)
  })
  it('adds, duplicates, reorders and deletes slides', () => {
    let doc = { pages: [page([]), page([newText({ text: 'two', x: 0, y: 0, w: 100 })])] } as unknown as Design
    let index = 0
    const ed = {
      get design() { return doc },
      updateDoc: (fn: (d: Design) => Design) => { doc = fn(doc) },
      setPageIndex: (i: number) => { index = i },
      setSelection: () => {},
    } as unknown as Editor
    const [first, second] = doc.pages
    duplicateSlide(ed, 1)
    expect(doc.pages.length).toBe(3)
    expect(index).toBe(2)
    expect(doc.pages[2].id).not.toBe(second.id)
    expect(doc.pages[2].elements[0].id).not.toBe(second.elements[0].id)
    moveSlide(ed, 0, 2)
    expect(doc.pages[2].id).toBe(first.id)
    deleteSlide(ed, 2)
    expect(doc.pages.map((p) => p.id)).not.toContain(first.id)
    expect(index).toBe(1)
    while (addSlide(ed, doc.pages.length - 1)) { /* fill up */ }
    expect(doc.pages.length).toBe(MAX_SLIDES)
  })
  it('keeps carousel page numbers in order, but not ones the user rewrote', () => {
    const num = (t: string) => newText({ text: t, x: 0, y: 0, w: 100, slideNumber: true })
    const pages = [page([num('1 / 3')]), page([num('2 / 3')]), page([num('my favourite!')])]
    const out = renumberSlides([pages[1], pages[0], pages[2], page([])])
    expect(out.map((p) => (p.elements[0] as TextEl | undefined)?.text)).toEqual(['1 / 4', '2 / 4', 'my favourite!', undefined])
    expect(out[2]).toBe(pages[2])
  })
  it('numbers carousel files so they sort in slide order', () => {
    expect(slideFileName('bunny', 0, 12, 'png')).toBe('bunny-01.png')
    expect(slideFileName('bunny', 11, 12, 'jpg')).toBe('bunny-12.jpg')
    expect(slideFileName('bunny', 0, 1, 'png')).toBe('bunny.png')
  })
})

describe('smart resize', () => {
  it('stretches full-bleed backgrounds and keeps other elements inside the story safe area', () => {
    const story = getFormat('story')!
    const bg = newShape('rect', 0, 0, 1080, 1350)
    const logo = newImage(null, 930, 1200, 110, 110)
    const out = resizePage(page([bg, logo]), 1080, 1350, story.width, story.height, story.safe)
    const [b, l] = out.elements
    expect(b.w).toBeCloseTo(1080)
    expect(b.h).toBeCloseTo(1920)
    expect(l.y + l.h).toBeLessThanOrEqual(1920 - story.safe!.bottom + 0.5)
    expect(l.x + l.w).toBeLessThanOrEqual(1080 - story.safe!.right + 0.5)
  })
  it('keeps proportions when going to square', () => {
    const img = newImage(null, 200, 200, 400, 500)
    const [r] = resizePage(page([img]), 1080, 1350, 1080, 1080).elements
    expect(r.w / r.h).toBeCloseTo(0.8)
  })
})

describe('text fitting', () => {
  it('shrinks long text into the space the template reserved', () => {
    const t = newText({ text: 'Short', x: 0, y: 0, w: 500, size: 80 })
    const long = fitTextToHeight({ ...t, text: 'A longer product name' }, t.h)
    expect(long.size).toBeLessThan(80)
    expect(long.h).toBeLessThanOrEqual(t.h * 1.04 + 0.01)
  })
})

describe('product → design', () => {
  const prod = (patch: Partial<Product> = {}): Product => ({ ...emptyProduct(), id: uid(), name: 'Bunny Charm', price: 35000, shortDescription: 'Fluffy', ...patch })

  it('fills bound text without touching the product, and skips text the user edited', async () => {
    const p = prod()
    const before = structuredClone(p)
    const name = newText({ text: 'Your Product Name', x: 0, y: 0, w: 900, binding: 'product.name' })
    const edited: TextEl = { ...newText({ text: 'My own words', x: 0, y: 200, w: 900, binding: 'product.shortDescription' }), overridden: true }
    const values = await productValues(p, 'IDR')
    const { pages, snapshot } = fillFromProduct([page([name, edited])], p, values)
    const [n, e] = pages[0].elements as TextEl[]
    expect(n.text).toBe('Bunny Charm')
    expect(e.text).toBe('My own words')
    expect(p).toEqual(before)
    expect(snapshot.values['product.name']).toBe('Bunny Charm')
  })

  it('reports later price changes instead of applying them', async () => {
    const p = prod()
    const { pages, snapshot } = fillFromProduct([page([newText({ text: 'x', x: 0, y: 0, w: 500, binding: 'product.price' })])], p, await productValues(p, 'IDR'))
    const design = { pages, product: snapshot } as Design
    const changed = await productValues({ ...p, price: 40000 }, 'IDR')
    const diff = productChanges(design, changed)
    expect(diff).toHaveLength(1)
    expect(diff[0].binding).toBe('product.price')
    expect((design.pages[0].elements[0] as TextEl).text).toBe(diff[0].saved)
  })
})

describe('brand styles', () => {
  it('re-resolves role colors only when applied', () => {
    const style = { id: 's', name: 'S', colors: [{ id: 'c1', name: 'Mine', hex: '#123456' }], roles: { accent: 'c1' }, fonts: { heading: 'A', body: 'B', accent: 'C' }, logoAssetId: null, watermarkAssetId: null, createdAt: 0, updatedAt: 0 }
    expect(resolveColor(style, 'accent')).toBe('#123456')
    const shape = newShape('rect', 0, 0, 10, 10, { fill: { color: '#f8bbb9', role: 'accent' } })
    const custom = newShape('rect', 0, 0, 10, 10, { fill: { color: '#abcdef' } })
    const [p] = applyBrand([page([shape, custom])], style)
    expect((p.elements[0] as typeof shape).fill!.color).toBe('#123456')
    expect((p.elements[1] as typeof custom).fill!.color).toBe('#abcdef')
    // The original page is untouched (designs keep their own copy).
    expect(shape.fill!.color).toBe('#f8bbb9')
  })
})

describe('designs & storage', () => {
  async function addMedia() {
    const id = uid()
    await db.media.add({ id, blob: new Blob(['px'], { type: 'image/png' }), name: 'p.png', type: 'image/png', size: 2, origin: 'upload', createdAt: Date.now() })
    return id
  }
  function design(mediaId: string): Design {
    const now = Date.now()
    return {
      id: uid(), name: 'Post', formatId: 'feed-portrait', width: 1080, height: 1350, pages: [page([newImage(mediaId, 0, 0, 100, 100)])],
      templateId: null, brandStyleId: null, product: null, status: 'draft', favorite: false, caption: '', hashtags: '', exports: [], createdAt: now, updatedAt: now, revision: 1,
    }
  }

  it('counts design photos as in use and frees them when the design is deleted', async () => {
    const m = await addMedia()
    const d = design(m)
    await db.designs.add(d)
    expect(await isMediaReferenced(m)).toBe(true)
    await deleteDesign(d)
    expect(await db.media.get(m)).toBeUndefined()
  })

  it('keeps a photo that a product still uses', async () => {
    const m = await addMedia()
    const d = design(m)
    await db.designs.add(d)
    await db.products.add({ ...emptyProduct(), id: uid(), name: 'P', photos: [{ mediaId: m, view: 'main' }] })
    await deleteDesign(d)
    expect(await db.media.get(m)).toBeDefined()
  })

  it('backs up and restores designs with their thumbnails', async () => {
    const m = await addMedia()
    await db.designs.add({ ...design(m), thumb: new Blob(['thumb'], { type: 'image/webp' }) })
    const zip = await exportBackup()
    await Promise.all(db.tables.map((t) => t.clear()))
    await restoreBackup(zip)
    const [d] = await db.designs.toArray()
    expect(d.name).toBe('Post')
    expect(d.thumb).toBeInstanceOf(Blob)
    expect(await db.media.get(m)).toBeDefined()
  })
})

describe('export helpers', () => {
  it('never offers a size above the 4096px limit', () => {
    expect(exportScales(1080, 1920).find((s) => s.s === 2)!.ok).toBe(true)
    expect(exportScales(3000, 3000).find((s) => s.s === 2)!.ok).toBe(false)
  })
  it('makes safe file names', () => {
    expect(safeFileName('Kucing Mochi — New! ✨')).toBe('kucing-mochi-new')
    expect(safeFileName('???')).toBe('yumori-design')
  })
})
