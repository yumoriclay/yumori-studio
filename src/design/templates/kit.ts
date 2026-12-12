import type { DecorId } from '../../brand/decor'
import { uid } from '../../db/db'
import { FALLBACK_HEX } from '../brand'
import { newDecor, newImage, newShape, newText, paintOf } from '../elements'
import type { Background, ColorRole, DesignElement, ImageEl, MaskShape, Page, ShapeEl, ShapeKind, TextBinding, TextEl } from '../types'

/**
 * Template authoring kit. Templates are written for a 1080×1350 base canvas
 * using brand ROLES (never raw hex), so they follow the active Brand Style.
 */

export const TEMPLATE_CATEGORIES = [
  'Daily Product', 'New Arrival', 'Restock', 'Best Seller', 'Product Details',
  'Custom Order', 'Behind the Scenes', 'Promotion', 'Announcement', 'Customer Love',
] as const
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number]

export const COLLECTIONS = [
  { id: 'sweet', name: 'Sweet Whimsy', blurb: 'Blush pinks, scallops, ribbons & polka dots' },
  { id: 'sky', name: 'Dreamy Sky', blurb: 'Soft blue & lavender, clouds and twinkles' },
  { id: 'journal', name: 'Little Journal', blurb: 'Grid paper, polaroids, washi tape & handwriting' },
  { id: 'wonderland', name: 'Tiny Wonderland', blurb: 'Mushrooms, mint & butter, playful stickers' },
] as const
export type CollectionId = (typeof COLLECTIONS)[number]['id']

export interface TemplateDef {
  id: string
  name: string
  category: TemplateCategory
  collection: CollectionId
  /** First = the format it was designed for; others are produced by smart resize. */
  formats: string[]
  tags?: string[]
  /** 'carousel' templates build several slides. */
  kind?: 'single' | 'carousel'
  build: () => Page | Page[]
}

/** Every slide a template builds (single templates have one). */
export function templatePages(t: TemplateDef): Page[] {
  const p = t.build()
  return Array.isArray(p) ? p : [p]
}

/** Story / Reel cover templates are drawn on a 1080×1920 canvas. */
export const VH = 1920

export const W = 1080
export const H = 1350

export const P = (role: ColorRole) => paintOf(FALLBACK_HEX[role], role)

export const solid = (role: ColorRole): Background => ({ kind: 'solid', paint: P(role) })
export const gradient = (from: ColorRole, to: ColorRole, angle = 0): Background => ({ kind: 'gradient', from: P(from), to: P(to), angle })
export const pattern = (bg: ColorRole, dot: ColorRole, kind: 'dots' | 'grid' | 'stripes' | 'gingham', size = 54): Background =>
  ({ kind: 'pattern', paint: P(bg), dot: P(dot), pattern: kind, size })

type TextOpts = Partial<TextEl> & { bind?: TextBinding }
function txt(font: 'heading' | 'body' | 'accent', family: string, defaults: Partial<TextEl>) {
  return (text: string, x: number, y: number, w: number, o: TextOpts = {}) => {
    const { bind, ...rest } = o
    return newText({
      text, x, y, w, font: { family, role: font }, ...defaults, ...rest,
      ...(bind ? { binding: bind, label: rest.label ?? BIND_LABEL[bind] } : {}),
    })
  }
}
const BIND_LABEL: Record<TextBinding, string> = {
  'product.name': 'Product name', 'product.price': 'Price', 'product.shortDescription': 'Short description',
  'product.description': 'Description', 'product.material': 'Material', 'product.size': 'Size',
  'product.color': 'Color', 'product.category': 'Category',
}

/** Rounded display headings (Fredoka). */
export const heading = txt('heading', 'Fredoka Variable', { size: 92, weight: 600, paint: P('deep'), lineHeight: 1.05 })
/** Friendly body copy (Nunito). */
export const body = txt('body', 'Nunito Variable', { size: 36, weight: 600, paint: P('text'), lineHeight: 1.35 })
/** Handwritten accents (Caveat). */
export const script = txt('accent', 'Caveat Variable', { size: 64, weight: 600, paint: P('primary'), lineHeight: 1.05 })

export const pill = (role: ColorRole, padX = 34, padY = 14, radius = 999) => ({ paint: P(role), padX, padY, radius })

export function photo(x: number, y: number, w: number, h: number, o: Partial<ImageEl> & { label?: string; view?: NonNullable<ImageEl['slot']>['productPhoto'] } = {}) {
  const { label = 'Product photo', view = 'main', ...rest } = o
  return newImage(null, x, y, w, h, { name: label, slot: { label, productPhoto: view }, ...rest })
}

export const mask = (m: MaskShape, radius = 0) => ({ mask: m, radius })
export const border = (role: ColorRole, width: number, dash = false) => ({ border: { paint: P(role), width, dash } })
export const softShadow = { shadow: { color: 'rgba(138,86,84,0.22)', blur: 40, x: 0, y: 18 } }

/** The active brand logo (resolved when the template is used). Locked brand element. */
export function logo(x: number, y: number, size: number) {
  return newImage(null, x, y, size, size, { name: 'Logo', source: { kind: 'asset', refId: '@logo' }, fit: 'contain', brand: true, locked: true })
}
/** Original artwork by built-in key (mascot, characters). */
export function artwork(key: string, x: number, y: number, w: number, h: number, name = 'Yumori') {
  return newImage(null, x, y, w, h, { name, source: { kind: 'asset', refId: `@${key}` }, fit: 'contain', brand: true, locked: true })
}

export function deco(id: DecorId, x: number, y: number, size: number, role: ColorRole, rotation = 0) {
  return { ...newDecor(id, x, y, size, FALLBACK_HEX[role], role), rotation, name: id }
}

export function shape(kind: ShapeKind, x: number, y: number, w: number, h: number, fill: ColorRole | null, o: Partial<ShapeEl> & { strokeRole?: ColorRole; strokeWidth?: number; dash?: boolean } = {}) {
  const { strokeRole, strokeWidth = 4, dash, ...rest } = o
  return newShape(kind, x, y, w, h, {
    fill: fill ? P(fill) : null,
    ...(strokeRole ? { stroke: { paint: P(strokeRole), width: strokeWidth, dash } } : {}),
    ...rest,
  })
}

export function page(background: Background, elements: Page['elements']): Page {
  return { id: uid(), background, elements }
}

/** Groups the given elements (moved together in the editor). */
export function group(...els: DesignElement[]): DesignElement[] {
  const g = uid()
  return els.map((e) => ({ ...e, groupId: g }))
}

const slideCounts = new Map<string, number>()
/** Number of slides a template produces (1 for single designs). */
export function templateSlideCount(t: TemplateDef): number {
  if (t.kind !== 'carousel') return 1
  let n = slideCounts.get(t.id)
  if (n === undefined) { n = templatePages(t).length; slideCounts.set(t.id, n) }
  return n
}
