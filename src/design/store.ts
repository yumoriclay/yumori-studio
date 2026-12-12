import { unlinkDesign } from '../content/store'
import { db, uid } from '../db/db'
import type { BrandStyle, ID, Product } from '../db/types'
import { formatPrice } from '../lib/format'
import { pagesMediaIds, releaseMedia } from '../lib/media'
import { applyBrand } from './brand'
import { clonePage, resizePage } from './elements'
import { getFormat } from './formats'
import { fitTextToHeight, renderThumb, textHeight } from './render'
import { getTemplate, H, templatePages, W, type TemplateDef } from './templates'
import type { CustomTemplate, Design, DesignStatus, ImageEl, Page, ProductSnapshot, TextBinding } from './types'

export const MAX_VERSIONS = 30

export async function activeBrandStyle(): Promise<BrandStyle | undefined> {
  const prefs = (await db.settings.get('preferences'))?.value as { activeBrandStyleId?: ID } | undefined
  return (prefs?.activeBrandStyleId && (await db.brandStyles.get(prefs.activeBrandStyleId))) || (await db.brandStyles.toCollection().first())
}

/** Waits for every font used by text elements, then recomputes text heights. */
export async function reflowText(pages: Page[]): Promise<Page[]> {
  const fams = new Set<string>()
  for (const p of pages) for (const e of p.elements) if (e.type === 'text') fams.add(`${e.italic ? 'italic ' : ''}${e.weight} 40px "${e.font.family}"`)
  await Promise.all([...fams].map((f) => document.fonts.load(f).catch(() => undefined)))
  return pages.map((p) => ({ ...p, elements: p.elements.map((e) => (e.type === 'text' ? { ...e, h: textHeight(e) } : e)) }))
}

/** Resolves "@logo" / "@<builtInKey>" artwork references to stored media. */
async function resolveArtwork(pages: Page[], style: BrandStyle | undefined): Promise<Page[]> {
  const cache = new Map<string, ID | null>()
  const lookup = async (ref: string) => {
    if (cache.has(ref)) return cache.get(ref)!
    let mediaId: ID | null = null
    if (ref === '@logo') {
      const a = style?.logoAssetId ? await db.assets.get(style.logoAssetId) : await db.assets.where('builtInKey').equals('logo-circle').first()
      mediaId = a?.mediaId ?? null
    } else {
      mediaId = (await db.assets.where('builtInKey').equals(ref.slice(1)).first())?.mediaId ?? null
    }
    cache.set(ref, mediaId)
    return mediaId
  }
  const out: Page[] = []
  for (const p of pages) {
    const elements = []
    for (const e of p.elements) {
      if (e.type === 'image' && e.source?.kind === 'asset' && e.source.refId?.startsWith('@') && !e.mediaId) {
        const mediaId = await lookup(e.source.refId)
        // Artwork missing (deleted asset): drop it rather than show an empty box.
        if (!mediaId) continue
        elements.push({ ...e, mediaId })
      } else elements.push(e)
    }
    out.push({ ...p, elements })
  }
  return out
}

/** Builds ready-to-edit pages from a built-in template for a format. */
export async function pagesFromTemplate(t: TemplateDef, formatId: string, style?: BrandStyle): Promise<{ pages: Page[]; width: number; height: number }> {
  const fmt = getFormat(formatId) ?? getFormat(t.formats[0])!
  const base = getFormat(t.formats[0]) ?? { width: W, height: H }
  let pages = templatePages(t)
  pages = applyBrand(pages, style)
  pages = await resolveArtwork(pages, style)
  pages = await reflowText(pages)
  if (fmt.width !== base.width || fmt.height !== base.height) pages = pages.map((p) => resizePage(p, base.width, base.height, fmt.width, fmt.height, fmt.safe))
  return { pages, width: fmt.width, height: fmt.height }
}

/* ───────────── Product auto-fill ───────────── */

export async function productValues(p: Product, currency: string): Promise<Record<TextBinding, string>> {
  const cat = p.categoryId ? (await db.categories.get(p.categoryId))?.name ?? '' : ''
  return {
    'product.name': p.name,
    'product.price': p.price != null ? formatPrice(p.price, currency) : '',
    'product.shortDescription': p.shortDescription,
    'product.description': p.description || p.shortDescription,
    'product.material': p.material,
    'product.size': p.size,
    'product.color': p.color,
    'product.category': cat,
  }
}

/**
 * Fills bound text and empty photo slots from a product. Text the user has
 * already edited (`overridden`) is left alone unless `force` is set.
 * The Product Library record itself is never modified.
 */
export function fillFromProduct(pages: Page[], product: Product, values: Record<TextBinding, string>, opts: { force?: boolean; photos?: boolean } = {}): { pages: Page[]; snapshot: ProductSnapshot } {
  const used: Partial<Record<TextBinding, string>> = {}
  const views = product.photos
  const pick = (want: NonNullable<ImageEl['slot']>['productPhoto']) => {
    if (typeof want === 'number') return views[want]?.mediaId ?? views[0]?.mediaId ?? null
    return (views.find((v) => v.view === want) ?? views.find((v) => v.view === 'main') ?? views[0])?.mediaId ?? null
  }
  const out = pages.map((p) => ({
    ...p,
    elements: p.elements.map((e) => {
      if (e.type === 'text' && e.binding && (!e.overridden || opts.force)) {
        const v = values[e.binding]
        used[e.binding] = v
        // Empty product field: keep the template text so the layout isn't left with a hole.
        if (!v) return e
        // Fit into the space the template gave this text (box keeps its centre line).
        const fitted = fitTextToHeight({ ...e, text: v, overridden: false, size: e.fitSize ?? e.size, fitSize: e.fitSize ?? e.size }, e.fitH ?? e.h)
        return { ...fitted, fitH: e.fitH ?? e.h, y: e.y + ((e.fitH ?? e.h) - fitted.h) / 2 - ((e.fitH ?? e.h) - e.h) / 2 }
      }
      if (e.type === 'image' && e.slot && (opts.photos ?? true) && (!e.mediaId || opts.force)) {
        const mediaId = pick(e.slot.productPhoto ?? 'main')
        return mediaId ? { ...e, mediaId, fit: 'cover' as const, crop: { zoom: 1, ox: 0, oy: 0 }, source: { kind: 'product' as const, refId: product.id } } : e
      }
      return e
    }),
  }))
  return { pages: out, snapshot: { productId: product.id, values: used } }
}

/** Bound fields whose saved value differs from the product's current data. */
export function productChanges(design: Design, values: Record<TextBinding, string>) {
  if (!design.product) return []
  return (Object.entries(design.product.values) as [TextBinding, string][])
    .filter(([k, v]) => values[k] !== undefined && values[k] !== v)
    .map(([k, v]) => ({ binding: k, saved: v, current: values[k] }))
}

/* ───────────── Designs ───────────── */

export async function createDesign(init: { name: string; formatId: string; width: number; height: number; pages: Page[]; templateId?: string | null; product?: ProductSnapshot | null }): Promise<Design> {
  const style = await activeBrandStyle()
  const now = Date.now()
  const d: Design = {
    id: uid(), name: init.name, formatId: init.formatId, width: init.width, height: init.height, pages: init.pages,
    templateId: init.templateId ?? null, brandStyleId: style?.id ?? null, product: init.product ?? null,
    status: 'draft', favorite: false, caption: '', hashtags: '', exports: [], createdAt: now, updatedAt: now, revision: 1,
  }
  d.thumb = await renderThumb(d.pages[0], d.width, d.height).catch(() => undefined)
  await db.designs.add(d)
  if (init.templateId) await bumpTemplateUse(init.templateId)
  return d
}

export function blankPage(): Page {
  return { id: uid(), background: { kind: 'solid', paint: { color: '#fdf2ea', role: 'background' } }, elements: [] }
}

/** Saves the working copy. With a label, also records a version in history. */
export async function saveDesign(d: Design, versionLabel?: string): Promise<Design> {
  const prev = await db.designs.get(d.id)
  const thumb = await renderThumb(d.pages[0], d.width, d.height).catch(() => prev?.thumb)
  const next: Design = { ...d, thumb, updatedAt: Date.now(), revision: (prev?.revision ?? d.revision) + 1 }
  await db.designs.put(next)
  if (versionLabel) {
    await db.designVersions.add({
      id: uid(), designId: d.id, revision: next.revision, label: versionLabel, savedAt: next.updatedAt,
      snapshot: { name: d.name, formatId: d.formatId, width: d.width, height: d.height, pages: structuredClone(d.pages) }, thumb,
    })
    await pruneVersions(d.id)
  }
  // Photos removed from the design are freed only if nothing else uses them.
  if (prev) {
    const now = pagesMediaIds(next.pages)
    const gone = [...pagesMediaIds(prev.pages)].filter((id) => !now.has(id))
    if (gone.length) await releaseMedia(gone)
  }
  return next
}

async function pruneVersions(designId: ID) {
  const all = await db.designVersions.where('designId').equals(designId).sortBy('savedAt')
  const extra = all.slice(0, Math.max(0, all.length - MAX_VERSIONS))
  if (extra.length) {
    await db.designVersions.bulkDelete(extra.map((v) => v.id))
    await releaseMedia(extra.flatMap((v) => [...pagesMediaIds(v.snapshot.pages)]))
  }
}

export async function duplicateDesign(d: Design, name = `${d.name} (copy)`): Promise<Design> {
  const now = Date.now()
  const copy: Design = { ...structuredClone(d), id: uid(), name, pages: d.pages.map(clonePage), status: 'draft', favorite: false, exports: [], createdAt: now, updatedAt: now, revision: 1 }
  await db.designs.add(copy)
  return copy
}

export async function deleteDesign(d: Design) {
  const versions = await db.designVersions.where('designId').equals(d.id).toArray()
  await db.transaction('rw', db.designs, db.designVersions, async () => {
    await db.designs.delete(d.id)
    await db.designVersions.where('designId').equals(d.id).delete()
  })
  await unlinkDesign(d.id)
  await releaseMedia([...pagesMediaIds(d.pages), ...versions.flatMap((v) => [...pagesMediaIds(v.snapshot.pages)])])
}

export async function setDesignStatus(id: ID, status: DesignStatus) {
  await db.designs.update(id, { status, updatedAt: Date.now() })
}

/* ───────────── Templates: favorites, usage, custom ───────────── */

export async function getTemplatePrefs(): Promise<{ favorites: string[]; uses: Record<string, number> }> {
  const v = (await db.settings.get('templatePrefs'))?.value as { favorites?: string[]; uses?: Record<string, number> } | undefined
  return { favorites: v?.favorites ?? [], uses: v?.uses ?? {} }
}

async function setTemplatePrefs(fn: (p: { favorites: string[]; uses: Record<string, number> }) => void) {
  await db.transaction('rw', db.settings, async () => {
    const p = await getTemplatePrefs()
    fn(p)
    await db.settings.put({ key: 'templatePrefs', value: p })
  })
}

export const toggleTemplateFavorite = (id: string) =>
  setTemplatePrefs((p) => { p.favorites = p.favorites.includes(id) ? p.favorites.filter((x) => x !== id) : [...p.favorites, id] })

export const bumpTemplateUse = (id: string) => setTemplatePrefs((p) => { p.uses[id] = (p.uses[id] ?? 0) + 1 })

export async function saveAsTemplate(src: { name: string; formatId: string; width: number; height: number; pages: Page[] }, meta: { name: string; category: string; collection: string; basedOn: string | null }): Promise<CustomTemplate> {
  const t: CustomTemplate = {
    id: `custom-${uid()}`, name: meta.name, category: meta.category, collection: meta.collection, formatId: src.formatId,
    width: src.width, height: src.height, pages: src.pages.map(clonePage), basedOn: meta.basedOn, createdAt: Date.now(),
  }
  t.thumb = await renderThumb(t.pages[0], t.width, t.height).catch(() => undefined)
  await db.customTemplates.add(t)
  return t
}

/** Copies a built-in template into "My templates" so it can be changed freely. */
export async function duplicateBuiltIn(templateId: string, formatId: string) {
  const t = getTemplate(templateId)
  if (!t) throw new Error('Template not found')
  const { pages, width, height } = await pagesFromTemplate(t, formatId, await activeBrandStyle())
  return saveAsTemplate({ name: t.name, formatId, width, height, pages }, { name: `${t.name} (my copy)`, category: t.category, collection: t.collection, basedOn: t.id })
}

export async function deleteCustomTemplate(t: CustomTemplate) {
  await db.customTemplates.delete(t.id)
  await releaseMedia([...pagesMediaIds(t.pages)])
}
