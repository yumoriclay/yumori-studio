import { elementBounds } from '../design/elements'
import { renderToCanvas, type Quality } from '../design/render'
import { shapePath } from '../design/shapes'
import type { DesignElement, ImageEl, Page } from '../design/types'
import { frameWindow } from './frames'
import { clipFx, locate, overlayFx, type Segment } from './timeline'
import type { VideoProject } from './types'

/**
 * Draws one video frame: frame background → clip (inside the frame's window,
 * with its enter/exit effect) → frame decorations → stickers & text.
 * The preview and the MP4 export both use this, so they match.
 */

type Layer = HTMLCanvasElement
interface OverlayLayer { canvas: Layer; x: number; y: number; w: number; h: number; key: string }
export interface Prepared {
  bg: Layer | null
  top: Layer | null
  window: ImageEl | null
  overlays: Map<string, OverlayLayer>
  frameKey: string
}

const PAD = 40
const blank = (p: Page, elements: DesignElement[]): Page => ({ ...p, elements })

/** Renders the static frame layers and each overlay once, so playback only composites bitmaps. */
export async function prepareLayers(p: Pick<VideoProject, 'width' | 'height' | 'frame' | 'overlays' | 'background'>, scale: number, quality: Quality, previous?: Prepared): Promise<Prepared> {
  const W = p.width
  const H = p.height
  const page = p.frame.page
  const win = frameWindow(page)
  let bg: Layer | null = null
  let top: Layer | null = null
  const frameKey = JSON.stringify([page, p.background, W, H, scale, quality])
  if (previous && previous.frameKey === frameKey) {
    bg = previous.bg
    top = previous.top
  } else if (page && win) {
    const i = page.elements.indexOf(win)
    const under = page.elements.slice(0, i)
    const over = page.elements.slice(i + 1)
    // The window's own shadow goes under the video, its border over it.
    const shadowCopy: ImageEl = { ...win, slot: undefined, border: undefined, backdrop: { color: p.background } }
    const borderCopy: ImageEl = { ...win, slot: undefined, shadow: undefined, backdrop: undefined }
    bg = await renderToCanvas(blank(page, [...under, shadowCopy]), W, H, { scale, placeholders: false, quality })
    top = await renderToCanvas({ ...blank(page, [borderCopy, ...over]), background: page.background }, W, H, { scale, placeholders: false, transparent: true, quality })
  }
  const overlays = new Map<string, OverlayLayer>()
  for (const o of p.overlays) {
    const key = JSON.stringify(o.el) + scale + quality
    const prev = previous?.overlays.get(o.id)
    if (prev && prev.key === key) { overlays.set(o.id, prev); continue }
    const b = elementBounds(o.el)
    const x = b.x - PAD
    const y = b.y - PAD
    const w = b.w + PAD * 2
    const h = b.h + PAD * 2
    const el = { ...o.el, x: o.el.x - x, y: o.el.y - y }
    const canvas = await renderToCanvas({ id: o.id, background: { kind: 'solid', paint: { color: '#0000' } }, elements: [el] }, w, h, { scale, placeholders: false, transparent: true, quality })
    overlays.set(o.id, { canvas, x, y, w, h, key })
  }
  return { bg, top, window: win, overlays, frameKey }
}

/** Frees the GPU memory of prepared layers. */
export function releaseLayers(l: Prepared | null, keep?: Prepared) {
  if (!l) return
  const keepSet = new Set(keep ? [keep.bg, keep.top, ...[...keep.overlays.values()].map((o) => o.canvas)] : [])
  for (const c of [l.bg, l.top, ...[...l.overlays.values()].map((o) => o.canvas)]) {
    if (c && !keepSet.has(c)) { c.width = 0; c.height = 0 }
  }
}

export interface FrameImage { image: CanvasImageSource; width: number; height: number }

let filterSupport: boolean | null = null
function canFilter(ctx: CanvasRenderingContext2D) {
  if (filterSupport === null) filterSupport = typeof ctx.filter === 'string'
  return filterSupport
}

/**
 * Draws timeline time t into ctx. ctx may be any size: drawing is in project
 * units scaled by `scale`.
 */
export function compose(ctx: CanvasRenderingContext2D, p: Pick<VideoProject, 'width' | 'height' | 'overlays' | 'background'>, L: Prepared, segs: Segment[], total: number, t: number, frame: (seg: Segment) => FrameImage | null, scale: number) {
  const W = p.width
  const H = p.height
  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.globalAlpha = 1
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = p.background
  ctx.fillRect(0, 0, W, H)
  if (L.bg) ctx.drawImage(L.bg, 0, 0, W, H)

  const win = L.window ?? { x: 0, y: 0, w: W, h: H, rotation: 0, mask: 'rect' as const, radius: 0 }
  const at = locate(segs, Math.min(t, Math.max(0, total - 1e-4)))
  if (at) {
    const img = frame(at.seg)
    const fx = clipFx(at.seg.clip, at.local, at.seg.length)
    ctx.save()
    ctx.translate(win.x + win.w / 2, win.y + win.h / 2)
    ctx.rotate((win.rotation * Math.PI) / 180)
    ctx.translate(-win.w / 2, -win.h / 2)
    ctx.clip(shapePath(win.mask, win.w, win.h, win.radius))
    if (img && img.width && img.height) {
      const c = at.seg.clip
      const s = (c.fit === 'cover' ? Math.max(win.w / img.width, win.h / img.height) : Math.min(win.w / img.width, win.h / img.height)) * fx.scale
      const dw = img.width * s
      const dh = img.height * s
      ctx.globalAlpha = fx.alpha
      if (fx.blur > 0 && canFilter(ctx)) ctx.filter = `blur(${(fx.blur * Math.min(win.w, win.h) * scale).toFixed(1)}px)`
      ctx.drawImage(img.image, (win.w - dw) / 2 + fx.dx * win.w, (win.h - dh) / 2, dw, dh)
      ctx.filter = 'none'
      ctx.globalAlpha = 1
    }
    if (fx.white > 0) {
      ctx.fillStyle = `rgba(255,250,246,${fx.white.toFixed(3)})`
      ctx.fillRect(0, 0, win.w, win.h)
    }
    ctx.restore()
  }
  if (L.top) ctx.drawImage(L.top, 0, 0, W, H)

  for (const o of p.overlays) {
    const l = L.overlays.get(o.id)
    if (!l) continue
    const fx = overlayFx(o, t, total)
    if (!fx.visible || fx.alpha <= 0) continue
    ctx.save()
    ctx.globalAlpha = Math.min(1, fx.alpha)
    const cx = l.x + l.w / 2
    const cy = l.y + l.h / 2 + fx.dy * H
    ctx.translate(cx, cy)
    if (fx.rotate) ctx.rotate((fx.rotate * Math.PI) / 180)
    if (fx.scale !== 1) ctx.scale(fx.scale, fx.scale)
    ctx.drawImage(l.canvas, -l.w / 2, -l.h / 2, l.w, l.h)
    ctx.restore()
  }
  ctx.restore()
}
