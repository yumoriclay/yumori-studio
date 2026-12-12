import type { DecorId } from '../brand/decor'
import type { ID } from '../db/types'

/**
 * Design document model.
 * Coordinates are in output pixels of the design's format (e.g. 1080×1350).
 * Every element is a flat item on a page; groups are expressed with `groupId`
 * so moving/locking a group never needs nested trees.
 */

/** Brand color roles a template can ask for. Resolved from the active Brand Style. */
export const COLOR_ROLES = ['background', 'surface', 'primary', 'deep', 'text', 'accent', 'accent2', 'highlight', 'sky', 'fresh'] as const
export type ColorRole = (typeof COLOR_ROLES)[number]
export const COLOR_ROLE_LABEL: Record<ColorRole, string> = {
  background: 'Background', surface: 'Card / paper', primary: 'Primary', deep: 'Primary deep', text: 'Text',
  accent: 'Accent pink', accent2: 'Accent lavender', highlight: 'Highlight yellow', sky: 'Soft blue', fresh: 'Fresh mint',
}
export type FontRole = 'heading' | 'body' | 'accent'

/** A literal color, optionally remembering which brand role it came from. */
export interface Paint {
  color: string
  role?: ColorRole
}

export type Background =
  | { kind: 'solid'; paint: Paint }
  | { kind: 'gradient'; from: Paint; to: Paint; angle: number }
  | { kind: 'pattern'; paint: Paint; dot: Paint; pattern: 'dots' | 'grid' | 'stripes' | 'gingham'; size: number }
  | { kind: 'image'; mediaId: ID; tint?: Paint; tintOpacity?: number }

export type MaskShape = 'rect' | 'circle' | 'arch' | 'scallop' | 'heart' | 'cloud' | 'blob' | 'ticket'

export interface Border {
  paint: Paint
  width: number
  dash?: boolean
}

export interface Shadow {
  color: string
  blur: number
  x: number
  y: number
}

interface ElBase {
  id: ID
  name?: string
  x: number
  y: number
  w: number
  h: number
  /** Degrees, clockwise, around the element centre. */
  rotation: number
  opacity: number
  locked: boolean
  hidden?: boolean
  groupId?: ID
  /** Template brand element (logo, signature decor). Locked by default. */
  brand?: boolean
  shadow?: Shadow
}

export type PhotoFit = 'cover' | 'contain' | 'manual'

export interface ImageEl extends ElBase {
  type: 'image'
  mediaId: ID | null
  /** Where it came from, so asset/product links survive. */
  source?: { kind: 'upload' | 'asset' | 'product'; refId?: ID }
  /** A template photo slot: shows a placeholder until filled; can bind to a product photo. */
  slot?: { label: string; productPhoto?: 'main' | 'detail' | 'closeup' | 'packaging' | 'lifestyle' | number }
  fit: PhotoFit
  /** For manual fit: zoom ≥ 1 relative to cover, offset −1..1 of the free travel. */
  crop: { zoom: number; ox: number; oy: number }
  /** Content rotation in 90° steps and mirroring, applied inside the frame. */
  turn: 0 | 90 | 180 | 270
  flipX?: boolean
  mask: MaskShape
  radius: number
  border?: Border
  /** Fill drawn behind the image (shows with contain fit / transparent PNGs). */
  backdrop?: Paint
}

export type TextBinding = 'product.name' | 'product.price' | 'product.shortDescription' | 'product.description' | 'product.material' | 'product.size' | 'product.color' | 'product.category'

export interface TextEl extends ElBase {
  type: 'text'
  text: string
  font: { family: string; role?: FontRole }
  size: number
  weight: number
  italic?: boolean
  uppercase?: boolean
  paint: Paint
  align: 'left' | 'center' | 'right'
  /** Multiplier of font size. */
  lineHeight: number
  /** Pixels between letters. */
  letterSpacing: number
  stroke?: { paint: Paint; width: number }
  /** Rounded pill/label behind the text. */
  bg?: { paint: Paint; padX: number; padY: number; radius: number }
  /** Auto-filled from the Product Library. `overridden` once the user edits it. */
  binding?: TextBinding
  /** Carousel page number ("2 / 5"): kept up to date when slides are added, moved or removed. */
  slideNumber?: boolean
  overridden?: boolean
  /** Template placeholder hint shown in Quick Edit. */
  label?: string
  /** Space reserved by the template for bound text; long product text shrinks to fit it. */
  fitH?: number
  /** Font size the template chose before any shrink-to-fit. */
  fitSize?: number
}

export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'star' | 'heart' | 'scallop' | 'arch' | 'blob' | 'sparkle' | 'cloud' | 'ticket'

export interface ShapeEl extends ElBase {
  type: 'shape'
  shape: ShapeKind
  fill: Paint | null
  stroke?: Border
  radius: number
}

export interface DecorEl extends ElBase {
  type: 'decor'
  decor: DecorId
  paint: Paint
}

export type DesignElement = ImageEl | TextEl | ShapeEl | DecorEl

export interface Page {
  id: ID
  background: Background
  elements: DesignElement[]
}

export type DesignStatus = 'draft' | 'ready' | 'published' | 'archived'

export interface ExportRecord {
  at: number
  format: 'png' | 'jpg' | 'zip'
  width: number
  height: number
  fileName: string
}

export interface ProductSnapshot {
  productId: ID
  /** Values as they were put into the design (never auto-updated). */
  values: Partial<Record<TextBinding, string>>
}

export interface Design {
  id: ID
  name: string
  formatId: string
  width: number
  height: number
  pages: Page[]
  templateId: string | null
  brandStyleId: ID | null
  product: ProductSnapshot | null
  status: DesignStatus
  favorite: boolean
  caption: string
  hashtags: string
  thumb?: Blob
  exports: ExportRecord[]
  createdAt: number
  updatedAt: number
  /** Bumped on every save; used by version history. */
  revision: number
}

export interface DesignVersion {
  id: ID
  designId: ID
  revision: number
  label: string
  savedAt: number
  snapshot: Pick<Design, 'name' | 'formatId' | 'width' | 'height' | 'pages'>
  thumb?: Blob
}

/** A user-saved template (from a design or a duplicated built-in). */
export interface CustomTemplate {
  id: ID
  name: string
  category: string
  collection: string
  formatId: string
  width: number
  height: number
  pages: Page[]
  basedOn: string | null
  thumb?: Blob
  createdAt: number
}
