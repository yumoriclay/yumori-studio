/**
 * Data model for YUMORI STUDIO.
 * Every record carries timestamps; IndexedDB schema versions live in db.ts.
 * Large binaries (photos, fonts, artwork) live ONLY in `media`; every other
 * table references them by id, so originals are stored once and never altered.
 */

export type ID = string

/** Original uploaded file + a small preview, stored separately. */
export interface MediaRecord {
  id: ID
  /** The original file, byte-for-byte as uploaded. Never modified. */
  blob: Blob
  /** Downscaled WebP preview (max 480px) for fast grids. Absent for non-images. */
  thumb?: Blob
  name: string
  type: string
  size: number
  width?: number
  height?: number
  /** Videos and audio: length in seconds. */
  duration?: number
  origin: 'upload' | 'builtin' | 'import'
  createdAt: number
}

export const PHOTO_VIEWS = ['main', 'detail', 'closeup', 'packaging', 'lifestyle'] as const
export type PhotoView = (typeof PHOTO_VIEWS)[number]
export const PHOTO_VIEW_LABEL: Record<PhotoView, string> = {
  main: 'Main photo',
  detail: 'Detail',
  closeup: 'Close-up',
  packaging: 'Packaging',
  lifestyle: 'Lifestyle',
}

export interface ProductPhoto {
  mediaId: ID
  view: PhotoView
}

export const PRODUCT_STATUSES = ['available', 'made_to_order', 'coming_soon', 'sold_out'] as const
export type ProductStatus = (typeof PRODUCT_STATUSES)[number]
export const PRODUCT_STATUS_LABEL: Record<ProductStatus, string> = {
  available: 'Available',
  made_to_order: 'Made to order',
  coming_soon: 'Coming soon',
  sold_out: 'Sold out',
}

export interface Product {
  id: ID
  name: string
  sku: string
  /** Category id (ProductCategory.id). */
  categoryId: ID | null
  description: string
  shortDescription: string
  /** Price in the shop currency; null = not set. */
  price: number | null
  material: string
  color: string
  size: string
  /** null = not tracked (e.g. made to order). */
  stock: number | null
  status: ProductStatus
  archived: boolean
  photos: ProductPhoto[]
  notes: string
  createdAt: number
  updatedAt: number
}

export interface ProductCategory {
  id: ID
  name: string
  order: number
}

export const ASSET_KINDS = [
  'logo', 'mascot', 'illustration', 'sticker', 'frame', 'texture', 'watermark', 'element',
] as const
export type AssetKind = (typeof ASSET_KINDS)[number]
export const ASSET_KIND_LABEL: Record<AssetKind, string> = {
  logo: 'Logos',
  mascot: 'Mascot',
  illustration: 'Illustrations',
  sticker: 'Stickers',
  frame: 'Frames',
  texture: 'Textures',
  watermark: 'Watermarks',
  element: 'Elements',
}

export interface BrandAsset {
  id: ID
  mediaId: ID
  name: string
  kind: AssetKind
  folderId: ID | null
  favorite: boolean
  tags: string[]
  /** Shipped with the app (original YUMORI CLAY artwork). Restorable from Settings. */
  builtIn: boolean
  /** Stable key for built-ins so they are never seeded twice. */
  builtInKey?: string
  createdAt: number
  updatedAt: number
}

export interface AssetFolder {
  id: ID
  name: string
  createdAt: number
}

export interface BrandColor {
  id: ID
  name: string
  hex: string
}

export interface BrandFonts {
  heading: string
  body: string
  accent: string
}

/**
 * A brand style (palette + fonts + logo). Designs (Phase 2) will store a
 * snapshot of the values they use, so editing a style never silently
 * changes saved designs.
 */
export interface BrandStyle {
  id: ID
  name: string
  colors: BrandColor[]
  /** Which palette color plays which role in brand-aware templates (role → color id). */
  roles?: Partial<Record<string, ID>>
  fonts: BrandFonts
  logoAssetId: ID | null
  watermarkAssetId: ID | null
  createdAt: number
  updatedAt: number
}

export interface CustomFont {
  id: ID
  family: string
  mediaId: ID
  createdAt: number
}

export interface SettingRow {
  key: string
  value: unknown
}

export interface Preferences {
  ownerName: string
  currency: string
  activeBrandStyleId: ID | null
  lowStockThreshold: number
}

export const DEFAULT_PREFERENCES: Preferences = {
  ownerName: '',
  currency: 'IDR',
  activeBrandStyleId: null,
  lowStockThreshold: 3,
}
