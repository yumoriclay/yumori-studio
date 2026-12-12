import { db } from '../db/db'
import type { ID } from '../db/types'
import { DEFAULT_PREFERENCES, type Preferences } from '../db/types'
import { clonePage, resizePage } from './elements'
import { getFormat } from './formats'
import { activeBrandStyle, blankPage, createDesign, fillFromProduct, pagesFromTemplate, productValues } from './store'
import { getTemplate } from './templates'
import type { Page, ProductSnapshot } from './types'

export interface StartOptions {
  /** Built-in template id or a custom template id ("custom-…"). */
  templateId?: string | null
  formatId: string
  width?: number
  height?: number
  productId?: ID | null
  name?: string
  /** Number of blank pages (carousel slides) when not starting from a template. */
  slides?: number
}

/** Creates a new design (blank, from a template, optionally filled from a product) and returns its id. */
export async function startDesign(o: StartOptions): Promise<ID> {
  const fmt = getFormat(o.formatId)
  let width = o.width ?? fmt?.width ?? 1080
  let height = o.height ?? fmt?.height ?? 1350
  let pages: Page[] = Array.from({ length: Math.max(1, Math.min(20, Math.round(o.slides ?? 1))) }, () => blankPage())
  let name = o.name ?? 'Untitled design'
  let templateId: string | null = null

  if (o.templateId?.startsWith('custom-')) {
    const t = await db.customTemplates.get(o.templateId)
    if (!t) throw new Error('That template no longer exists.')
    pages = t.pages.map(clonePage)
    if (t.width !== width || t.height !== height) pages = pages.map((p) => resizePage(p, t.width, t.height, width, height, fmt?.safe))
    name = o.name ?? t.name
    templateId = t.id
  } else if (o.templateId) {
    const t = getTemplate(o.templateId)
    if (!t) throw new Error('That template no longer exists.')
    const built = await pagesFromTemplate(t, fmt ? o.formatId : t.formats[0], await activeBrandStyle())
    pages = built.pages
    if (built.width !== width || built.height !== height) pages = pages.map((p) => resizePage(p, built.width, built.height, width, height, fmt?.safe))
    name = o.name ?? t.name
    templateId = t.id
  } else if (!fmt) {
    width = Math.round(width); height = Math.round(height)
  }

  let product: ProductSnapshot | null = null
  if (o.productId) {
    const p = await db.products.get(o.productId)
    if (p) {
      const prefs = { ...DEFAULT_PREFERENCES, ...((await db.settings.get('preferences'))?.value as Partial<Preferences> | undefined) }
      const filled = fillFromProduct(pages, p, await productValues(p, prefs.currency))
      pages = filled.pages
      product = filled.snapshot
      name = o.name ?? `${p.name} · ${name}`
    }
  }

  const d = await createDesign({ name, formatId: fmt ? o.formatId : 'custom', width, height, pages, templateId, product })
  return d.id
}
