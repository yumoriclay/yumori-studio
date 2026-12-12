import { decorDataUrl } from '../brand/decor'
import { db } from '../db/db'
import type { ID } from '../db/types'
import { shapePath } from './shapes'
import type { Background, DecorEl, DesignElement, ImageEl, Page, ShapeEl, TextEl } from './types'

/**
 * The ONE renderer used for the editor preview, thumbnails and exports, so an
 * export always matches what was on screen. Pure Canvas2D, no dependencies.
 */

/* ───────────── Image sources ───────────── */

type Drawable = ImageBitmap | HTMLImageElement
export type Quality = 'preview' | 'full'
const PREVIEW_MAX = 2048

const imageCache = new Map<string, Promise<Drawable | null>>()

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image decode failed'))
    img.src = src
  })
}

async function decodeMedia(id: ID, quality: Quality): Promise<Drawable | null> {
  const m = await db.media.get(id)
  if (!m) return null
  if (m.type === 'image/svg+xml' || typeof createImageBitmap === 'undefined') {
    const url = URL.createObjectURL(m.blob)
    try { return await loadHtmlImage(url) } finally { setTimeout(() => URL.revokeObjectURL(url), 0) }
  }
  const big = Math.max(m.width ?? 0, m.height ?? 0)
  if (quality === 'preview' && big > PREVIEW_MAX) {
    const s = PREVIEW_MAX / big
    return createImageBitmap(m.blob, { resizeWidth: Math.round(m.width! * s), resizeHeight: Math.round(m.height! * s), resizeQuality: 'high' })
  }
  return createImageBitmap(m.blob)
}

export function getMediaImage(id: ID, quality: Quality = 'preview'): Promise<Drawable | null> {
  const key = `${quality}:${id}`
  let p = imageCache.get(key)
  if (!p) {
    p = decodeMedia(id, quality).catch(() => null)
    imageCache.set(key, p)
  }
  return p
}

export function getDecorImage(decor: DecorEl['decor'], color: string): Promise<Drawable | null> {
  const key = `decor:${decor}:${color}`
  let p = imageCache.get(key)
  if (!p) {
    p = loadHtmlImage(decorDataUrl(decor, color)).catch(() => null)
    imageCache.set(key, p)
  }
  return p
}

/** Frees decoded full-resolution images (call after exports / when leaving the editor). */
export function releaseImages(quality?: Quality) {
  for (const [k, p] of imageCache) {
    if (!quality || k.startsWith(`${quality}:`)) {
      imageCache.delete(k)
      p.then((d) => { if (d && 'close' in d) d.close() })
    }
  }
}

/** Synchronously available images for one render pass. */
export interface ImageSet {
  media: Map<ID, Drawable | null>
  decor: Map<string, Drawable | null>
}

/** Loads every image and font a page needs. */
export async function prepare(pages: Page[], quality: Quality = 'preview'): Promise<ImageSet> {
  const media = new Map<ID, Drawable | null>()
  const decor = new Map<string, Drawable | null>()
  const jobs: Promise<unknown>[] = []
  const fonts = new Set<string>()
  for (const page of pages) {
    if (page.background.kind === 'image') {
      const id = page.background.mediaId
      jobs.push(getMediaImage(id, quality).then((d) => media.set(id, d)))
    }
    for (const e of page.elements) {
      if (e.type === 'image' && e.mediaId) {
        const id = e.mediaId
        jobs.push(getMediaImage(id, quality).then((d) => media.set(id, d)))
      } else if (e.type === 'decor') {
        const key = `${e.decor}:${e.paint.color}`
        jobs.push(getDecorImage(e.decor, e.paint.color).then((d) => decor.set(key, d)))
      } else if (e.type === 'text') {
        fonts.add(fontString(e, 40))
      }
    }
  }
  for (const f of fonts) jobs.push(document.fonts.load(f).catch(() => undefined))
  await Promise.all(jobs)
  return { media, decor }
}

/* ───────────── Text layout ───────────── */

export function fontString(e: Pick<TextEl, 'italic' | 'weight' | 'size' | 'font'>, size = e.size) {
  return `${e.italic ? 'italic ' : ''}${e.weight} ${size}px "${e.font.family}", "Nunito Variable", sans-serif`
}

const supportsLetterSpacing = typeof CanvasRenderingContext2D !== 'undefined' && 'letterSpacing' in CanvasRenderingContext2D.prototype

let measureCtx: CanvasRenderingContext2D | null = null
function mctx() {
  measureCtx ??= document.createElement('canvas').getContext('2d')!
  return measureCtx
}

function applyFont(ctx: CanvasRenderingContext2D, e: TextEl) {
  ctx.font = fontString(e)
  if (supportsLetterSpacing) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${e.letterSpacing}px`
}

function measure(ctx: CanvasRenderingContext2D, e: TextEl, s: string) {
  const w = ctx.measureText(s).width
  return supportsLetterSpacing ? w : w + Math.max(0, s.length - 1) * e.letterSpacing
}

export function displayText(e: TextEl) {
  return e.uppercase ? e.text.toUpperCase() : e.text
}

/** Word-wraps text to the element width. Returns lines with their widths. */
export function layoutText(e: TextEl, ctx: CanvasRenderingContext2D = mctx()) {
  applyFont(ctx, e)
  const maxW = Math.max(1, e.w - (e.bg ? e.bg.padX * 2 : 0))
  const lines: { text: string; width: number }[] = []
  for (const para of displayText(e).split('\n')) {
    const words = para.split(/(\s+)/)
    let cur = ''
    for (const word of words) {
      const next = cur + word
      if (cur && measure(ctx, e, next.trimEnd()) > maxW && word.trim()) {
        lines.push({ text: cur.trimEnd(), width: measure(ctx, e, cur.trimEnd()) })
        cur = word.trimStart()
        // Break very long single words character by character.
        while (measure(ctx, e, cur) > maxW && cur.length > 1) {
          let i = cur.length - 1
          while (i > 1 && measure(ctx, e, cur.slice(0, i)) > maxW) i--
          lines.push({ text: cur.slice(0, i), width: measure(ctx, e, cur.slice(0, i)) })
          cur = cur.slice(i)
        }
      } else {
        cur = next
      }
    }
    lines.push({ text: cur.trimEnd(), width: measure(ctx, e, cur.trimEnd()) })
  }
  const lineH = e.size * e.lineHeight
  const height = lines.length * lineH + (e.bg ? e.bg.padY * 2 : 0)
  return { lines, lineH, height }
}

/** Height a text element needs for its content at its current width. */
/**
 * Shrinks the font (down to `minScale` of its size) until the text fits in
 * `maxH`. Used when product text replaces template text, so a long name
 * doesn't spill onto the next line of the layout.
 */
export function fitTextToHeight(e: TextEl, maxH: number, minScale = 0.55): TextEl {
  let n = { ...e, h: textHeight(e) }
  const min = e.size * minScale
  while (n.h > maxH * 1.04 && n.size > min) {
    const size = Math.max(min, n.size * 0.94)
    n = { ...n, size, letterSpacing: n.letterSpacing * (size / n.size) }
    n.h = textHeight(n)
  }
  return n
}

export function textHeight(e: TextEl) {
  return Math.ceil(layoutText(e).height)
}

/* ───────────── Drawing ───────────── */

function fillBackground(ctx: CanvasRenderingContext2D, b: Background, w: number, h: number, imgs: ImageSet) {
  switch (b.kind) {
    case 'solid':
      ctx.fillStyle = b.paint.color
      ctx.fillRect(0, 0, w, h)
      break
    case 'gradient': {
      // angle 0 = top → bottom, 90 = left → right
      const a = (b.angle * Math.PI) / 180
      const dx = Math.sin(a), dy = Math.cos(a)
      const r = (Math.abs(w * dx) + Math.abs(h * dy)) / 2
      const cx = w / 2, cy = h / 2
      const g = ctx.createLinearGradient(cx - dx * r, cy - dy * r, cx + dx * r, cy + dy * r)
      g.addColorStop(0, b.from.color)
      g.addColorStop(1, b.to.color)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      break
    }
    case 'pattern': {
      ctx.fillStyle = b.paint.color
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = b.dot.color
      ctx.strokeStyle = b.dot.color
      const s = Math.max(8, b.size)
      if (b.pattern === 'dots') {
        for (let y = s / 2, row = 0; y < h + s; y += s, row++)
          for (let x = (row % 2 ? s : s / 2); x < w + s; x += s) { ctx.beginPath(); ctx.arc(x, y, s * 0.09, 0, Math.PI * 2); ctx.fill() }
      } else if (b.pattern === 'grid') {
        ctx.lineWidth = Math.max(1, s * 0.035)
        for (let x = 0; x <= w; x += s) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
        for (let y = 0; y <= h; y += s) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
      } else if (b.pattern === 'stripes') {
        for (let x = 0; x < w; x += s * 2) ctx.fillRect(x, 0, s, h)
      } else {
        ctx.globalAlpha = 0.5
        for (let x = 0; x < w; x += s * 2) ctx.fillRect(x, 0, s, h)
        for (let y = 0; y < h; y += s * 2) ctx.fillRect(0, y, w, s)
        ctx.globalAlpha = 1
      }
      break
    }
    case 'image': {
      const img = imgs.media.get(b.mediaId)
      if (img) {
        const s = Math.max(w / img.width, h / img.height)
        ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s)
      } else {
        ctx.fillStyle = '#fde3e0'
        ctx.fillRect(0, 0, w, h)
      }
      if (b.tint) {
        ctx.globalAlpha = b.tintOpacity ?? 0.3
        ctx.fillStyle = b.tint.color
        ctx.fillRect(0, 0, w, h)
        ctx.globalAlpha = 1
      }
      break
    }
  }
}

/** Placement of an image inside its frame, in frame-local coordinates. */
export function imagePlacement(e: ImageEl, iw: number, ih: number) {
  const rotated = e.turn === 90 || e.turn === 270
  const sw = rotated ? ih : iw
  const sh = rotated ? iw : ih
  const cover = Math.max(e.w / sw, e.h / sh)
  const contain = Math.min(e.w / sw, e.h / sh)
  const scale = e.fit === 'contain' ? contain : e.fit === 'cover' ? cover : cover * Math.max(1, e.crop.zoom)
  const freeX = Math.max(0, (sw * scale - e.w) / 2)
  const freeY = Math.max(0, (sh * scale - e.h) / 2)
  const ox = e.fit === 'manual' ? e.crop.ox : 0
  const oy = e.fit === 'manual' ? e.crop.oy : 0
  return { scale, cx: e.w / 2 + ox * freeX, cy: e.h / 2 + oy * freeY, freeX, freeY, sw, sh }
}

function drawPlaceholder(ctx: CanvasRenderingContext2D, e: ImageEl, showLabel: boolean) {
  ctx.fillStyle = '#fde3e0'
  ctx.fillRect(0, 0, e.w, e.h)
  ctx.fillStyle = 'rgba(171,112,109,0.18)'
  const s = Math.max(18, Math.min(e.w, e.h) / 10)
  for (let y = s / 2; y < e.h; y += s) for (let x = s / 2; x < e.w; x += s) { ctx.beginPath(); ctx.arc(x, y, s * 0.08, 0, Math.PI * 2); ctx.fill() }
  if (!showLabel) return
  const fs = Math.max(14, Math.min(e.w, e.h) / 12)
  ctx.fillStyle = '#ab706d'
  ctx.font = `600 ${fs}px "Fredoka Variable", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('＋ ' + (e.slot?.label ?? 'Photo'), e.w / 2, e.h / 2)
}

function drawImageEl(ctx: CanvasRenderingContext2D, e: ImageEl, imgs: ImageSet, opts: RenderOptions) {
  const clip = shapePath(e.mask, e.w, e.h, e.radius)
  ctx.save()
  if (e.shadow) {
    // Shadow follows the mask outline.
    ctx.save()
    applyShadow(ctx, e)
    ctx.fillStyle = e.backdrop?.color ?? '#fffaf6'
    ctx.fill(clip)
    ctx.restore()
  }
  ctx.clip(clip)
  if (e.backdrop) { ctx.fillStyle = e.backdrop.color; ctx.fillRect(0, 0, e.w, e.h) }
  const img = e.mediaId ? imgs.media.get(e.mediaId) : null
  if (img) {
    const p = imagePlacement(e, img.width, img.height)
    ctx.translate(p.cx, p.cy)
    ctx.rotate((e.turn * Math.PI) / 180)
    if (e.flipX) ctx.scale(-1, 1)
    ctx.drawImage(img, (-img.width * p.scale) / 2, (-img.height * p.scale) / 2, img.width * p.scale, img.height * p.scale)
  } else if (e.slot || e.mediaId) {
    drawPlaceholder(ctx, e, opts.placeholders)
  }
  ctx.restore()
  if (e.border && e.border.width > 0) {
    ctx.save()
    ctx.strokeStyle = e.border.paint.color
    ctx.lineWidth = e.border.width
    if (e.border.dash) ctx.setLineDash([e.border.width * 2.2, e.border.width * 1.6])
    ctx.clip(clip)
    ctx.lineWidth = e.border.width * 2 // inner stroke: half is clipped
    ctx.stroke(clip)
    ctx.restore()
  }
}

function applyShadow(ctx: CanvasRenderingContext2D, e: DesignElement) {
  if (!e.shadow) return
  ctx.shadowColor = e.shadow.color
  ctx.shadowBlur = e.shadow.blur
  ctx.shadowOffsetX = e.shadow.x
  ctx.shadowOffsetY = e.shadow.y
}

function drawShape(ctx: CanvasRenderingContext2D, e: ShapeEl) {
  const path = shapePath(e.shape, e.w, e.h, e.radius)
  ctx.save()
  applyShadow(ctx, e)
  if (e.fill && e.shape !== 'line') { ctx.fillStyle = e.fill.color; ctx.fill(path) }
  ctx.restore()
  if (e.stroke && e.stroke.width > 0) {
    ctx.strokeStyle = e.stroke.paint.color
    ctx.lineWidth = e.stroke.width
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (e.stroke.dash) ctx.setLineDash([e.stroke.width * 2.4, e.stroke.width * 1.8])
    ctx.stroke(path)
    ctx.setLineDash([])
  }
}

function drawText(ctx: CanvasRenderingContext2D, e: TextEl) {
  const { lines, lineH, height } = layoutText(e, ctx)
  applyFont(ctx, e)
  if (e.bg) {
    ctx.save()
    applyShadow(ctx, e)
    const maxLine = Math.max(...lines.map((l) => l.width))
    const bw = Math.min(e.w, maxLine + e.bg.padX * 2)
    const bx = e.align === 'left' ? 0 : e.align === 'right' ? e.w - bw : (e.w - bw) / 2
    ctx.fillStyle = e.bg.paint.color
    ctx.beginPath()
    ctx.roundRect(bx, 0, bw, height, Math.min(e.bg.radius, height / 2))
    ctx.fill()
    ctx.restore()
  } else {
    applyShadow(ctx, e)
  }
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  const top = e.bg ? e.bg.padY : 0
  const padX = e.bg ? e.bg.padX : 0
  lines.forEach((l, i) => {
    const inner = e.w - padX * 2
    const x = padX + (e.align === 'left' ? 0 : e.align === 'right' ? inner - l.width : (inner - l.width) / 2)
    const y = top + lineH * i + lineH / 2
    const draw = (fn: 'fillText' | 'strokeText') => {
      if (supportsLetterSpacing || !e.letterSpacing) ctx[fn](l.text, x, y)
      else {
        let cx = x
        for (const ch of l.text) { ctx[fn](ch, cx, y); cx += ctx.measureText(ch).width + e.letterSpacing }
      }
    }
    if (e.stroke && e.stroke.width > 0) {
      ctx.save()
      ctx.shadowColor = 'transparent'
      ctx.strokeStyle = e.stroke.paint.color
      ctx.lineWidth = e.stroke.width * 2
      ctx.lineJoin = 'round'
      draw('strokeText')
      ctx.restore()
    }
    ctx.fillStyle = e.paint.color
    draw('fillText')
    if (i === 0 && !e.bg) ctx.shadowColor = 'transparent'
  })
}

function drawDecor(ctx: CanvasRenderingContext2D, e: DecorEl, imgs: ImageSet) {
  const img = imgs.decor.get(`${e.decor}:${e.paint.color}`)
  if (!img) return
  applyShadow(ctx, e)
  // Keep the illustration's aspect ratio inside the box.
  const s = Math.min(e.w / img.width, e.h / img.height)
  ctx.drawImage(img, (e.w - img.width * s) / 2, (e.h - img.height * s) / 2, img.width * s, img.height * s)
}

export interface RenderOptions {
  /** Output pixels per design pixel. */
  scale: number
  /** Skip the background (transparent PNG export). */
  transparent?: boolean
  /** Draw "+ Photo" labels in empty photo slots (editor only). */
  placeholders: boolean
  /** Elements not to draw (e.g. text being edited in place). */
  skip?: Set<ID>
}

export function renderPage(ctx: CanvasRenderingContext2D, page: Page, w: number, h: number, imgs: ImageSet, opts: RenderOptions) {
  ctx.save()
  ctx.setTransform(opts.scale, 0, 0, opts.scale, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  if (!opts.transparent) fillBackground(ctx, page.background, w, h, imgs)
  for (const e of page.elements) {
    if (e.hidden || opts.skip?.has(e.id)) continue
    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, e.opacity))
    ctx.translate(e.x + e.w / 2, e.y + e.h / 2)
    ctx.rotate((e.rotation * Math.PI) / 180)
    ctx.translate(-e.w / 2, -e.h / 2)
    switch (e.type) {
      case 'image': drawImageEl(ctx, e, imgs, opts); break
      case 'shape': drawShape(ctx, e); break
      case 'text': drawText(ctx, e); break
      case 'decor': drawDecor(ctx, e, imgs); break
    }
    ctx.restore()
  }
  ctx.restore()
}

/** Renders a page to a new canvas (thumbnails, exports). */
export async function renderToCanvas(page: Page, w: number, h: number, opts: Omit<RenderOptions, 'scale'> & { maxSide?: number; scale?: number; quality?: Quality }) {
  const imgs = await prepare([page], opts.quality ?? 'preview')
  const scale = opts.scale ?? (opts.maxSide ? Math.min(1, opts.maxSide / Math.max(w, h)) : 1)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d', { alpha: true })!
  renderPage(ctx, page, w, h, imgs, { ...opts, scale })
  return canvas
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The browser could not encode the image (it may be too large for this device).'))), type, quality))
}

export async function renderThumb(page: Page, w: number, h: number, maxSide = 480): Promise<Blob> {
  const c = await renderToCanvas(page, w, h, { placeholders: true, maxSide })
  const b = await canvasToBlob(c, 'image/webp', 0.85)
  c.width = c.height = 0
  return b
}
