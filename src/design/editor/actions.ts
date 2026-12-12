import { uid } from '../../db/db'
import type { ID } from '../../db/types'
import { clonePage, elementBounds, renumberSlides, unionBounds } from '../elements'
import { fitTextToHeight, textHeight } from '../render'
import type { DesignElement, Page, TextEl } from '../types'
import type { Editor } from './useDesignEditor'

/** Puts a new element in the middle of the canvas (scaled to fit) and selects it. */
export function addElement(ed: Editor, el: DesignElement, opts: { keepPosition?: boolean } = {}) {
  const d = ed.design
  if (!d) return
  let e = el
  if (!opts.keepPosition) {
    const s = Math.min(1, (d.width * 0.8) / e.w, (d.height * 0.8) / e.h)
    const w = e.w * s, h = e.h * s
    e = { ...e, w, h, x: (d.width - w) / 2, y: (d.height - h) / 2 }
  }
  ed.updatePage((p) => ({ ...p, elements: [...p.elements, e] }))
  ed.setSelection([e.id])
}

/** Copies elements with fresh ids (and fresh group ids), offset a little. */
export function cloneElements(els: DesignElement[], offset = 30): DesignElement[] {
  const groups = new Map<ID, ID>()
  return els.map((e) => {
    const c = structuredClone(e)
    c.id = uid()
    c.x += offset
    c.y += offset
    c.locked = false
    if (c.groupId) {
      if (!groups.has(c.groupId)) groups.set(c.groupId, uid())
      c.groupId = groups.get(c.groupId)
    }
    return c
  })
}

export function duplicateSelection(ed: Editor) {
  if (!ed.selected.length) return
  const copies = cloneElements(ed.selected)
  ed.updatePage((p) => {
    const last = Math.max(...ed.selected.map((e) => p.elements.indexOf(e)))
    const els = [...p.elements]
    els.splice(last + 1, 0, ...copies)
    return { ...p, elements: els }
  })
  ed.setSelection(copies.map((c) => c.id))
}

/** Deletes selected, unlocked elements. Returns how many locked ones were skipped. */
export function deleteSelection(ed: Editor): number {
  const del = ed.selected.filter((e) => !e.locked).map((e) => e.id)
  if (del.length) {
    ed.updatePage((p) => ({ ...p, elements: p.elements.filter((e) => !del.includes(e.id)) }))
    ed.setSelection([])
  }
  return ed.selected.length - del.length
}

export type LayerMove = 'front' | 'forward' | 'backward' | 'back'

export function moveLayers(page: Page, ids: ID[], move: LayerMove): Page {
  const sel = page.elements.filter((e) => ids.includes(e.id))
  const rest = page.elements.filter((e) => !ids.includes(e.id))
  if (move === 'front') return { ...page, elements: [...rest, ...sel] }
  if (move === 'back') return { ...page, elements: [...sel, ...rest] }
  const els = [...page.elements]
  const idx = sel.map((e) => els.indexOf(e)).sort((a, b) => a - b)
  if (move === 'forward') {
    for (let i = idx.length - 1; i >= 0; i--) {
      const at = idx[i]
      if (at < els.length - 1 && !ids.includes(els[at + 1].id)) [els[at], els[at + 1]] = [els[at + 1], els[at]]
    }
  } else {
    for (const at of idx) if (at > 0 && !ids.includes(els[at - 1].id)) [els[at], els[at - 1]] = [els[at - 1], els[at]]
  }
  return { ...page, elements: els }
}

export function groupSelection(ed: Editor) {
  if (ed.selected.length < 2) return
  const g = uid()
  ed.updateElements(ed.selection, (e) => ({ ...e, groupId: g }))
}

export function ungroupSelection(ed: Editor) {
  ed.updateElements(ed.selection, (e) => ({ ...e, groupId: undefined }))
}

export function setLocked(ed: Editor, locked: boolean) {
  ed.updateElements(ed.selection, (e) => ({ ...e, locked }))
}

export type Align = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'

/** Aligns the selection (as one block) to the canvas. */
export function alignSelection(ed: Editor, a: Align) {
  const d = ed.design
  const box = unionBounds(ed.selected.map(elementBounds))
  if (!d || !box) return
  let dx = 0, dy = 0
  if (a === 'left') dx = -box.x
  if (a === 'hcenter') dx = (d.width - box.w) / 2 - box.x
  if (a === 'right') dx = d.width - box.w - box.x
  if (a === 'top') dy = -box.y
  if (a === 'vcenter') dy = (d.height - box.h) / 2 - box.y
  if (a === 'bottom') dy = d.height - box.h - box.y
  ed.updateElements(ed.selected.filter((e) => !e.locked).map((e) => e.id), (e) => ({ ...e, x: e.x + dx, y: e.y + dy }))
}

export function nudge(ed: Editor, dx: number, dy: number) {
  const ids = ed.selected.filter((e) => !e.locked).map((e) => e.id)
  if (ids.length) ed.updateElements(ids, (e) => ({ ...e, x: e.x + dx, y: e.y + dy }))
}

/** Updates text properties and re-measures its height (keeps the top edge). */
export function patchText(ed: Editor, id: ID, patch: Partial<TextEl>, markOverride = false) {
  ed.updateElements([id], (e) => {
    if (e.type !== 'text') return e
    const n: TextEl = { ...e, ...patch, ...(markOverride && e.binding ? { overridden: true } : {}) }
    return { ...n, h: textHeight(n) }
  })
}

/* Clipboard shared across designs in this tab. */
let clipboard: DesignElement[] = []
export function copySelection(ed: Editor) { if (ed.selected.length) clipboard = structuredClone(ed.selected) }
export function paste(ed: Editor) {
  if (!clipboard.length) return
  const copies = cloneElements(clipboard, 40)
  ed.updatePage((p) => ({ ...p, elements: [...p.elements, ...copies] }))
  ed.setSelection(copies.map((c) => c.id))
  clipboard = copies
}
export const hasClipboard = () => clipboard.length > 0

/**
 * Quick-edit typing into a template text slot: the text keeps to the space
 * the template reserved for it, shrinking a little if it gets long.
 */
export function typeIntoSlot(ed: Editor, id: ID, text: string) {
  ed.updateElements([id], (e) => {
    if (e.type !== 'text') return e
    const fitH = e.fitH ?? e.h
    const fitSize = e.fitSize ?? e.size
    const n = fitTextToHeight({ ...e, text, size: fitSize, letterSpacing: e.letterSpacing * (fitSize / e.size), fitH, fitSize, ...(e.binding ? { overridden: true } : {}) }, fitH)
    return { ...n, y: e.y + (e.h - n.h) / 2 }
  })
}

/* ───────────── Slides (carousel pages) ───────────── */

/** Instagram allows up to 20 slides in a carousel. */
export const MAX_SLIDES = 20

export function addSlide(ed: Editor, after: number, page?: Page) {
  const d = ed.design
  if (!d || d.pages.length >= MAX_SLIDES) return false
  const bg = d.pages[after]?.background ?? d.pages[0].background
  const p = page ?? { id: uid(), background: structuredClone(bg), elements: [] }
  ed.updateDoc((doc) => ({ ...doc, pages: renumberSlides([...doc.pages.slice(0, after + 1), p, ...doc.pages.slice(after + 1)]) }))
  ed.setPageIndex(after + 1)
  ed.setSelection([])
  return true
}

export function duplicateSlide(ed: Editor, i: number) {
  const d = ed.design
  if (!d) return false
  return addSlide(ed, i, clonePage(d.pages[i]))
}

export function deleteSlide(ed: Editor, i: number) {
  const d = ed.design
  if (!d || d.pages.length <= 1) return
  ed.updateDoc((doc) => ({ ...doc, pages: renumberSlides(doc.pages.filter((_, j) => j !== i)) }))
  ed.setPageIndex(Math.max(0, Math.min(i, d.pages.length - 2)))
  ed.setSelection([])
}

export function moveSlide(ed: Editor, from: number, to: number) {
  const d = ed.design
  if (!d || from === to || to < 0 || to >= d.pages.length) return
  ed.updateDoc((doc) => {
    const pages = [...doc.pages]
    const [p] = pages.splice(from, 1)
    pages.splice(to, 0, p)
    return { ...doc, pages: renumberSlides(pages) }
  })
  ed.setPageIndex(to)
}
