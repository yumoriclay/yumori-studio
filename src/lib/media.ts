import { db, uid } from '../db/db'
import type { ID, MediaRecord } from '../db/types'
import type { Page } from '../design/types'

export const MAX_IMAGE_BYTES = 60 * 1024 * 1024
export const MAX_FONT_BYTES = 15 * 1024 * 1024
const THUMB_MAX = 480

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'image/avif']
const FONT_EXT = /\.(ttf|otf|woff2?)$/i

export class MediaError extends Error {}

export function isSupportedImage(file: File | Blob): boolean {
  return IMAGE_TYPES.includes(file.type)
}

export function isFontFile(file: File): boolean {
  return FONT_EXT.test(file.name)
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new MediaError('This image could not be read. It may be damaged or in an unsupported format.')) }
    img.src = url
  })
}

/** Reads dimensions and builds a small WebP preview. The original blob is not touched. */
export async function analyzeImage(blob: Blob): Promise<{ width: number; height: number; thumb: Blob }> {
  const img = await loadImageElement(blob)
  let width = img.naturalWidth
  let height = img.naturalHeight
  // SVGs without intrinsic size report 0; give them a sensible default.
  if (!width || !height) { width = 512; height = 512 }
  const scale = Math.min(1, THUMB_MAX / Math.max(width, height))
  const tw = Math.max(1, Math.round(width * scale))
  const th = Math.max(1, Math.round(height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = tw
  canvas.height = th
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, tw, th)
  const thumb = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new MediaError('Could not create a preview.'))), 'image/webp', 0.86),
  )
  canvas.width = canvas.height = 0 // free GPU memory right away
  return { width, height, thumb }
}

/** Stores an uploaded image exactly as uploaded, plus a preview. Returns the media id. */
export async function addImage(file: File | Blob, opts: { name?: string; origin?: MediaRecord['origin'] } = {}): Promise<ID> {
  const name = opts.name ?? (file instanceof File ? file.name : 'image')
  if (!isSupportedImage(file)) {
    const hint = /heic|heif/i.test(file.type + name)
      ? ' HEIC photos from iPhone are not supported by browsers — please export as JPG (Settings → Camera → Formats → Most Compatible).'
      : ''
    throw new MediaError(`"${name}" is not a supported image (JPG, PNG, WebP, GIF, SVG or AVIF).${hint}`)
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new MediaError(`"${name}" is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_IMAGE_BYTES)} per image.`)
  }
  const { width, height, thumb } = await analyzeImage(file)
  const id = uid()
  await db.media.add({
    id, blob: file, thumb, name, type: file.type, size: file.size, width, height,
    origin: opts.origin ?? 'upload', createdAt: Date.now(),
  })
  return id
}

export async function addFontFile(file: File): Promise<ID> {
  if (!isFontFile(file)) throw new MediaError(`"${file.name}" is not a font file (TTF, OTF, WOFF or WOFF2).`)
  if (file.size > MAX_FONT_BYTES) throw new MediaError(`"${file.name}" is too large (${formatBytes(file.size)}).`)
  const id = uid()
  await db.media.add({ id, blob: file, name: file.name, type: file.type || 'font/ttf', size: file.size, origin: 'upload', createdAt: Date.now() })
  return id
}

/**
 * Every place that may point at a media record. Later phases (designs,
 * videos) add their own checks here so nothing in use is ever deleted.
 */
export async function isMediaReferenced(id: ID): Promise<boolean> {
  if (await db.assets.where('mediaId').equals(id).count()) return true
  if (await db.fonts.where('mediaId').equals(id).count()) return true
  let used = false
  await db.products.each((p) => { if (p.photos.some((ph) => ph.mediaId === id)) used = true })
  if (used) return true
  // Designs, saved versions and custom templates keep their photos alive.
  for (const t of [db.designs, db.designVersions, db.customTemplates] as const) {
    await (t as typeof db.designs).each((d) => {
      const pages = 'snapshot' in d ? (d as unknown as { snapshot: { pages: Page[] } }).snapshot.pages : d.pages
      if (!used && pagesMediaIds(pages).has(id)) used = true
    })
    if (used) return true
  }
  // Video projects: clips, music and any images in frames or overlays.
  await db.videoProjects.each((v) => {
    if (used) return
    if (v.clips.some((c) => c.mediaId === id) || v.music?.mediaId === id) used = true
    else if (v.overlays.some((o) => o.el.type === 'image' && o.el.mediaId === id)) used = true
    else if (v.frame.page && pagesMediaIds([v.frame.page]).has(id)) used = true
  })
  return used
}

export function pagesMediaIds(pages: Page[]): Set<ID> {
  const ids = new Set<ID>()
  for (const p of pages) {
    if (p.background.kind === 'image') ids.add(p.background.mediaId)
    for (const e of p.elements) if (e.type === 'image' && e.mediaId) ids.add(e.mediaId)
  }
  return ids
}

/** Deletes media that nothing references any more. Call after removing a reference. */
export async function releaseMedia(ids: ID[]): Promise<number> {
  let removed = 0
  for (const id of new Set(ids)) {
    if (!(await isMediaReferenced(id))) {
      await db.media.delete(id)
      removed++
    }
  }
  return removed
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(2)} GB`
}
