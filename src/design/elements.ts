import type { DecorId } from '../brand/decor'
import { uid } from '../db/db'
import type { ID } from '../db/types'
import { textHeight } from './render'
import type { ColorRole, DecorEl, DesignElement, FontRole, ImageEl, Page, Paint, ShapeEl, ShapeKind, TextEl } from './types'

/** Factories with sensible YUMORI defaults. Fonts/colors default to brand roles. */

export const paintOf = (color: string, role?: ColorRole): Paint => (role ? { color, role } : { color })

const base = (x: number, y: number, w: number, h: number) => ({ id: uid(), x, y, w, h, rotation: 0, opacity: 1, locked: false })

export function newText(p: Partial<TextEl> & { text: string; x: number; y: number; w: number }): TextEl {
  const el: TextEl = {
    ...base(p.x, p.y, p.w, 10),
    type: 'text',
    font: { family: 'Fredoka Variable', role: 'heading' as FontRole },
    size: 64, weight: 600, paint: paintOf('#8a5654', 'deep'), align: 'center', lineHeight: 1.15, letterSpacing: 0,
    ...p,
  } as TextEl
  el.h = textHeight(el)
  return el
}

export function newShape(shape: ShapeKind, x: number, y: number, w: number, h: number, p: Partial<ShapeEl> = {}): ShapeEl {
  return { ...base(x, y, w, h), type: 'shape', shape, fill: paintOf('#f8bbb9', 'accent'), radius: 0, ...p }
}

export function newDecor(decor: DecorId, x: number, y: number, size: number, color: string, role?: ColorRole, p: Partial<DecorEl> = {}): DecorEl {
  const h = decor === 'ribbon' ? size * 0.6 : decor.startsWith('washi') ? size * 0.27 : decor === 'cloud' ? size * 0.62 : decor === 'label-tag' ? size * 0.4 : size
  return { ...base(x, y, size, h), type: 'decor', decor, paint: paintOf(color, role), ...p }
}

export function newImage(mediaId: ID | null, x: number, y: number, w: number, h: number, p: Partial<ImageEl> = {}): ImageEl {
  return {
    ...base(x, y, w, h), type: 'image', mediaId, fit: 'cover', crop: { zoom: 1, ox: 0, oy: 0 }, turn: 0, mask: 'rect', radius: 0, ...p,
  }
}

/** Deep-copies a page giving every element (and group) a fresh id. */
export function clonePage(page: Page): Page {
  const groups = new Map<ID, ID>()
  return {
    id: uid(),
    background: structuredClone(page.background),
    elements: page.elements.map((e) => {
      const c = structuredClone(e)
      c.id = uid()
      if (c.groupId) {
        if (!groups.has(c.groupId)) groups.set(c.groupId, uid())
        c.groupId = groups.get(c.groupId)
      }
      return c
    }),
  }
}

/* ───────────── Geometry ───────────── */

export interface Box { x: number; y: number; w: number; h: number }

/** Axis-aligned bounds of a rotated element. */
export function elementBounds(e: Pick<DesignElement, 'x' | 'y' | 'w' | 'h' | 'rotation'>): Box {
  const a = (e.rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(a)), sin = Math.abs(Math.sin(a))
  const w = e.w * cos + e.h * sin
  const h = e.w * sin + e.h * cos
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2
  return { x: cx - w / 2, y: cy - h / 2, w, h }
}

export function unionBounds(boxes: Box[]): Box | null {
  if (!boxes.length) return null
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity
  for (const b of boxes) { x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h) }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}

/** Point (design coords) → element-local coords. */
export function toLocal(e: Pick<DesignElement, 'x' | 'y' | 'w' | 'h' | 'rotation'>, px: number, py: number) {
  const a = (-e.rotation * Math.PI) / 180
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2
  const dx = px - cx, dy = py - cy
  return { x: dx * Math.cos(a) - dy * Math.sin(a) + e.w / 2, y: dx * Math.sin(a) + dy * Math.cos(a) + e.h / 2 }
}

export function hitTest(e: DesignElement, px: number, py: number, tolerance = 0) {
  const l = toLocal(e, px, py)
  const t = tolerance + (e.type === 'shape' && e.shape === 'line' ? Math.max(12, (e.stroke?.width ?? 4) * 2) : 0)
  return l.x >= -t && l.y >= -t && l.x <= e.w + t && l.y <= e.h + t
}

/** Topmost hittable element under a point. */
export function elementAt(page: Page, px: number, py: number, tolerance = 0): DesignElement | null {
  for (let i = page.elements.length - 1; i >= 0; i--) {
    const e = page.elements[i]
    if (!e.hidden && hitTest(e, px, py, tolerance)) return e
  }
  return null
}

/** Expands a selection so whole groups are selected together. */
export function expandGroups(page: Page, ids: ID[]): ID[] {
  const groups = new Set(page.elements.filter((e) => ids.includes(e.id) && e.groupId).map((e) => e.groupId))
  return page.elements.filter((e) => ids.includes(e.id) || (e.groupId && groups.has(e.groupId))).map((e) => e.id)
}

/* ───────────── Smart resize ───────────── */

/**
 * Converts a page to another canvas size. Full-bleed elements stretch, other
 * elements keep their size ratio and their relative position (anchored to the
 * nearest edge or the centre), and text scales its font. Users fix details by hand.
 */
export interface Insets { top: number; bottom: number; left: number; right: number }

/**
 * Smart resize. Full-bleed elements (backgrounds, bands) stretch to the new
 * canvas; everything else is scaled uniformly and placed inside the target's
 * safe area (if any), keeping items that hug an edge on that edge.
 */
export function resizePage(page: Page, fromW: number, fromH: number, toW: number, toH: number, safe?: Insets): Page {
  const box = { x: safe?.left ?? 0, y: safe?.top ?? 0, w: toW - (safe ? safe.left + safe.right : 0), h: toH - (safe ? safe.top + safe.bottom : 0) }
  const s = Math.min(box.w / fromW, box.h / fromH)
  // Centre a scaled copy of the old canvas inside the box…
  const offX = box.x + (box.w - fromW * s) / 2
  const offY = box.y + (box.h - fromH * s) / 2
  const anchor = (pos: number, size: number, from: number, start: number, len: number, off: number) => {
    const c = pos + size / 2
    const rel = c / from
    // …but let items hugging an edge follow that edge of the box.
    if (rel < 0.2) return start + c * s
    if (rel > 0.8) return start + len - (from - c) * s
    return off + c * s
  }
  return {
    ...page,
    elements: page.elements.map((e) => {
      const bleedX = e.w >= fromW * 0.9 && e.x <= fromW * 0.05
      const bleedY = e.h >= fromH * 0.9 && e.y <= fromH * 0.05
      const w = bleedX ? e.w * (toW / fromW) : e.w * s
      const h = bleedY ? e.h * (toH / fromH) : e.h * s
      const cx = bleedX ? (e.x + e.w / 2) * (toW / fromW) : anchor(e.x, e.w, fromW, box.x, box.w, offX)
      const cy = bleedY ? (e.y + e.h / 2) * (toH / fromH) : anchor(e.y, e.h, fromH, box.y, box.h, offY)
      let n = { ...e, w, h, x: cx - w / 2, y: cy - h / 2 }
      // Full-width bands that touch the top/bottom edge keep touching it.
      if (bleedX && !bleedY && (e.type === 'shape' || e.type === 'image')) {
        const top = e.y <= fromH * 0.02 ? 0 : n.y
        const bottom = e.y + e.h >= fromH * 0.98 ? toH : n.y + n.h
        n = { ...n, y: top, h: bottom - top }
      }
      if (n.type === 'text') {
        const t = { ...n, size: n.size * s, letterSpacing: n.letterSpacing * s, fitH: n.fitH && n.fitH * s, fitSize: n.fitSize && n.fitSize * s, bg: n.bg && { ...n.bg, padX: n.bg.padX * s, padY: n.bg.padY * s, radius: n.bg.radius * s }, stroke: n.stroke && { ...n.stroke, width: n.stroke.width * s } }
        t.h = textHeight(t)
        t.y = cy - t.h / 2
        return t
      }
      if (n.type === 'image') return { ...n, radius: n.radius * s, border: n.border && { ...n.border, width: n.border.width * s } }
      if (n.type === 'shape') return { ...n, radius: n.radius * s, stroke: n.stroke && { ...n.stroke, width: n.stroke.width * s } }
      return n
    }),
    background: page.background.kind === 'pattern' ? { ...page.background, size: page.background.size * s } : page.background,
  }
}

/**
 * Updates "n / total" page numbers on carousel slides after slides were added,
 * moved or removed. Numbers the user rewrote into something else are left alone.
 * Unchanged pages keep their identity.
 */
export function renumberSlides(pages: Page[]): Page[] {
  return pages.map((p, i) => {
    const label = `${i + 1} / ${pages.length}`
    let changed = false
    const elements = p.elements.map((e) => {
      if (e.type !== 'text' || !e.slideNumber || e.text === label || !/^\s*\d+\s*\/\s*\d+\s*$/.test(e.text)) return e
      changed = true
      return { ...e, text: label }
    })
    return changed ? { ...p, elements } : p
  })
}
