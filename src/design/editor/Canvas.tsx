import { Lock } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { ID } from '../../db/types'
import { elementAt, elementBounds, expandGroups, toLocal, unionBounds, type Box } from '../elements'
import { getFormat, gridCropRect } from '../formats'
import { imagePlacement, prepare, renderPage, textHeight, type ImageSet } from '../render'
import type { DesignElement, ImageEl, TextEl } from '../types'
import { patchText } from './actions'
import type { Editor } from './useDesignEditor'

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
const HANDLES: Record<Handle, [number, number]> = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] }
const CURSOR: Record<Handle, string> = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' }
const MIN = 12

type Gesture =
  | { kind: 'move'; start: { x: number; y: number }; orig: Map<ID, { x: number; y: number }>; box: Box }
  | { kind: 'resize'; handle: Handle; el: DesignElement; shift: boolean }
  | { kind: 'scale-multi'; handle: Handle; box: Box; orig: DesignElement[] }
  | { kind: 'rotate'; el: DesignElement }
  | { kind: 'marquee'; start: { x: number; y: number }; cur: { x: number; y: number }; additive: boolean }
  | { kind: 'pan'; el: ImageEl; start: { x: number; y: number }; iw: number; ih: number }

export interface CanvasProps {
  ed: Editor
  zoom: number | 'fit'
  onScale?: (s: number) => void
  cropId: ID | null
  setCropId: (id: ID | null) => void
  showSafe: boolean
  showGrid: boolean
  onDropFiles: (files: File[], at: { x: number; y: number }) => void
}

export function Canvas({ ed, zoom, onScale, cropId, setCropId, showSafe, showGrid, onDropFiles }: CanvasProps) {
  const { design, page } = ed
  const viewport = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [vp, setVp] = useState({ w: 800, h: 600 })
  const [imgs, setImgs] = useState<ImageSet>({ media: new Map(), decor: new Map() })
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] })
  const [hover, setHover] = useState<ID | null>(null)
  const [editingId, setEditingId] = useState<ID | null>(null)
  const wheelTimer = useRef<number | undefined>(undefined)
  const W = design?.width ?? 1080
  const H = design?.height ?? 1350

  useLayoutEffect(() => {
    const el = viewport.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setVp({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fit = Math.max(0.05, Math.min((vp.w - 48) / W, (vp.h - 48) / H))
  const scale = zoom === 'fit' ? fit : zoom
  useEffect(() => { onScale?.(scale) }, [scale, onScale])

  // Load images/fonts the page needs; re-render once they're ready.
  useEffect(() => {
    if (!page) return
    let alive = true
    prepare([page], 'preview').then((s) => alive && setImgs(s))
    return () => { alive = false }
  }, [page])

  // Draw.
  useEffect(() => {
    const c = canvas.current
    if (!c || !page) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const pw = Math.round(W * scale * dpr), ph = Math.round(H * scale * dpr)
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph }
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, pw, ph)
    renderPage(ctx, page, W, H, imgs, { scale: scale * dpr, placeholders: true, skip: editingId ? new Set([editingId]) : undefined })
  }, [page, imgs, scale, W, H, editingId])

  const toDesign = useCallback((ev: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: (ev.clientX - r.left) / scale, y: (ev.clientY - r.top) / scale }
  }, [scale])

  const selected = ed.selected
  const single = selected.length === 1 ? selected[0] : null
  const selBox = useMemo(() => unionBounds(selected.map(elementBounds)), [selected])
  const allLocked = selected.length > 0 && selected.every((e) => e.locked)

  /* ───────── Snapping ───────── */
  const snapMove = (box: Box, dx: number, dy: number) => {
    if (!page) return { dx, dy, v: [], h: [] }
    const th = 6 / scale
    const xs = [0, W / 2, W], ys = [0, H / 2, H]
    for (const e of page.elements) {
      if (selected.some((s) => s.id === e.id) || e.hidden) continue
      const b = elementBounds(e)
      xs.push(b.x, b.x + b.w / 2, b.x + b.w)
      ys.push(b.y, b.y + b.h / 2, b.y + b.h)
    }
    const nx = box.x + dx, ny = box.y + dy
    let bestX: { d: number; at: number; off: number } | null = null
    for (const [off] of [[0], [box.w / 2], [box.w]]) for (const t of xs) {
      const d = Math.abs(nx + off - t)
      if (d < th && (!bestX || d < bestX.d)) bestX = { d, at: t, off }
    }
    let bestY: { d: number; at: number; off: number } | null = null
    for (const [off] of [[0], [box.h / 2], [box.h]]) for (const t of ys) {
      const d = Math.abs(ny + off - t)
      if (d < th && (!bestY || d < bestY.d)) bestY = { d, at: t, off }
    }
    return {
      dx: bestX ? bestX.at - bestX.off - box.x : dx,
      dy: bestY ? bestY.at - bestY.off - box.y : dy,
      v: bestX ? [bestX.at] : [],
      h: bestY ? [bestY.at] : [],
    }
  }

  /* ───────── Pointer handling ───────── */
  const onPointerDown = (ev: RPointerEvent) => {
    if (!page || ev.button > 0) return
    if (editingId) return
    const p = toDesign(ev)
    ;(ev.target as Element).setPointerCapture?.(ev.pointerId)
    const crop = cropId ? page.elements.find((e) => e.id === cropId) : null
    if (crop && crop.type === 'image') {
      const l = toLocal(crop, p.x, p.y)
      if (l.x >= 0 && l.y >= 0 && l.x <= crop.w && l.y <= crop.h && crop.mediaId) {
        const img = imgs.media.get(crop.mediaId)
        if (img) {
          ed.beginGesture()
          setGesture({ kind: 'pan', el: crop, start: p, iw: img.width, ih: img.height })
          return
        }
      }
      setCropId(null)
    }
    const hit = elementAt(page, p.x, p.y, 4 / scale)
    if (hit) {
      let ids = ed.selection
      if (ev.shiftKey) {
        const group = expandGroups(page, [hit.id])
        ids = ids.includes(hit.id) ? ids.filter((i) => !group.includes(i)) : [...ids, ...group]
        ed.setSelection(ids)
      } else if (!ids.includes(hit.id)) {
        ids = expandGroups(page, [hit.id])
        ed.setSelection(ids)
      }
      const movers = page.elements.filter((e) => ids.includes(e.id) && !e.locked)
      if (movers.length && ids.includes(hit.id)) {
        ed.beginGesture()
        setGesture({ kind: 'move', start: p, orig: new Map(movers.map((e) => [e.id, { x: e.x, y: e.y }])), box: unionBounds(movers.map(elementBounds))! })
      }
    } else {
      if (!ev.shiftKey) ed.setSelection([])
      setGesture({ kind: 'marquee', start: p, cur: p, additive: ev.shiftKey })
    }
  }

  const startHandle = (ev: RPointerEvent, handle: Handle | 'rotate') => {
    ev.stopPropagation()
    ;(ev.target as Element).setPointerCapture?.(ev.pointerId)
    ed.beginGesture()
    if (handle === 'rotate') { if (single) setGesture({ kind: 'rotate', el: single }); return }
    if (single) setGesture({ kind: 'resize', handle, el: single, shift: ev.shiftKey })
    else if (selBox) setGesture({ kind: 'scale-multi', handle, box: selBox, orig: selected.filter((e) => !e.locked) })
  }

  const onPointerMove = (ev: RPointerEvent) => {
    if (!page) return
    const p = toDesign(ev)
    if (!gesture) {
      if (ev.pointerType === 'mouse') setHover(elementAt(page, p.x, p.y, 4 / scale)?.id ?? null)
      return
    }
    switch (gesture.kind) {
      case 'move': {
        const s = ev.altKey ? { dx: p.x - gesture.start.x, dy: p.y - gesture.start.y, v: [], h: [] } : snapMove(gesture.box, p.x - gesture.start.x, p.y - gesture.start.y)
        setGuides({ v: s.v, h: s.h })
        ed.updateElements([...gesture.orig.keys()], (e) => {
          const o = gesture.orig.get(e.id)!
          return { ...e, x: o.x + s.dx, y: o.y + s.dy }
        })
        break
      }
      case 'marquee':
        setGesture({ ...gesture, cur: p })
        break
      case 'rotate': {
        const e = gesture.el
        const cx = e.x + e.w / 2, cy = e.y + e.h / 2
        let a = (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90
        if (ev.shiftKey) a = Math.round(a / 15) * 15
        else for (const t of [0, 90, 180, 270, 360, -90]) if (Math.abs(a - t) < 3) a = t
        a = ((a % 360) + 540) % 360 - 180
        ed.updateElements([e.id], (x) => ({ ...x, rotation: Math.round(a * 10) / 10 }))
        break
      }
      case 'resize':
        ed.updateElements([gesture.el.id], () => resizeElement(gesture.el, gesture.handle, p, ev.shiftKey))
        break
      case 'scale-multi': {
        const { box, handle } = gesture
        const [sx, sy] = HANDLES[handle]
        const ax = sx < 0 ? box.x + box.w : box.x, ay = sy < 0 ? box.y + box.h : box.y
        const kx = sx ? Math.abs(p.x - ax) / box.w : 1
        const ky = sy ? Math.abs(p.y - ay) / box.h : 1
        const k = Math.max(0.05, sx && sy ? Math.max(kx, ky) : sx ? kx : ky)
        const ox = sx < 0 ? ax - box.w * k : sx > 0 ? ax : box.x + (box.w - box.w * k) / 2
        const oy = sy < 0 ? ay - box.h * k : sy > 0 ? ay : box.y + (box.h - box.h * k) / 2
        const byId = new Map(gesture.orig.map((e) => [e.id, e]))
        ed.updateElements([...byId.keys()], (cur) => {
          const e = byId.get(cur.id)!
          const n = { ...e, x: ox + (e.x - box.x) * k, y: oy + (e.y - box.y) * k, w: e.w * k, h: e.h * k }
          if (n.type === 'text') return { ...n, size: (e as TextEl).size * k, letterSpacing: (e as TextEl).letterSpacing * k, fitH: undefined, fitSize: undefined }
          return n
        })
        break
      }
      case 'pan': {
        const e = gesture.el
        const base = e.fit === 'manual' ? e : { ...e, fit: 'manual' as const, crop: { zoom: e.fit === 'contain' ? 1 : 1, ox: 0, oy: 0 } }
        const pl = imagePlacement(base, gesture.iw, gesture.ih)
        const a = (-e.rotation * Math.PI) / 180
        const dx = p.x - gesture.start.x, dy = p.y - gesture.start.y
        const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a)
        const clamp = (v: number) => Math.max(-1, Math.min(1, v))
        ed.updateElements([e.id], (x) => ({
          ...x, fit: 'manual',
          crop: { zoom: base.crop.zoom, ox: pl.freeX ? clamp(base.crop.ox + lx / pl.freeX) : 0, oy: pl.freeY ? clamp(base.crop.oy + ly / pl.freeY) : 0 },
        }) as DesignElement)
        break
      }
    }
  }

  const onPointerUp = () => {
    if (!gesture) return
    if (gesture.kind === 'marquee' && page) {
      const m = norm(gesture.start, gesture.cur)
      if (m.w > 3 / scale || m.h > 3 / scale) {
        const hits = page.elements.filter((e) => !e.hidden && intersects(elementBounds(e), m)).map((e) => e.id)
        ed.setSelection(gesture.additive ? [...new Set([...ed.selection, ...hits])] : hits)
      }
    } else {
      ed.endGesture()
    }
    setGuides({ v: [], h: [] })
    setGesture(null)
  }

  const onDoubleClick = (ev: React.MouseEvent) => {
    if (!page) return
    const p = toDesign(ev)
    const hit = elementAt(page, p.x, p.y, 4 / scale)
    if (!hit || hit.locked) return
    if (hit.type === 'text') { ed.setSelection([hit.id]); setEditingId(hit.id) }
    if (hit.type === 'image' && hit.mediaId) { ed.setSelection([hit.id]); setCropId(hit.id) }
  }

  // Zoom photo with the wheel in crop mode.
  const onWheel = (ev: React.WheelEvent) => {
    if (!cropId || !page) return
    const e = page.elements.find((x) => x.id === cropId)
    if (!e || e.type !== 'image') return
    const z = Math.max(1, Math.min(5, (e.fit === 'manual' ? e.crop.zoom : 1) * (ev.deltaY < 0 ? 1.06 : 1 / 1.06)))
    // One undo step per burst of scrolling.
    ed.beginGesture()
    window.clearTimeout(wheelTimer.current)
    wheelTimer.current = window.setTimeout(ed.endGesture, 350)
    ed.updateElements([e.id], (x) => ({ ...x, fit: 'manual', crop: { ...(x as ImageEl).crop, zoom: z } }) as DesignElement)
  }

  // External request to edit text (from panels / keyboard).
  useEffect(() => {
    const onEdit = (e: Event) => setEditingId((e as CustomEvent<ID>).detail)
    window.addEventListener('yumori:edit-text', onEdit)
    return () => window.removeEventListener('yumori:edit-text', onEdit)
  }, [])

  if (!design || !page) return null
  const fmt = getFormat(design.formatId)
  const S = (v: number) => v * scale
  const showHandles = !gesture || gesture.kind === 'resize' || gesture.kind === 'rotate' || gesture.kind === 'scale-multi'
  const hoverEl = hover && !ed.selection.includes(hover) ? page.elements.find((e) => e.id === hover) : null
  const editing = editingId ? page.elements.find((e) => e.id === editingId) as TextEl | undefined : undefined

  return (
    <div ref={viewport} className="relative grid min-h-0 flex-1 place-items-center overflow-auto bg-[#f3e6de] grid-paper"
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
      onDrop={(e) => {
        e.preventDefault()
        const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'))
        if (files.length) onDropFiles(files, canvas.current ? toDesign(e) : { x: W / 2, y: H / 2 })
      }}>
      <div className="relative m-6 shrink-0 shadow-lift" style={{ width: S(W), height: S(H) }}>
        <canvas ref={canvas} aria-label="Design canvas" className="absolute inset-0 block size-full" style={{ width: S(W), height: S(H) }} />
        {/* Interaction layer */}
        <div className="absolute inset-0" style={{ touchAction: 'none', cursor: gesture?.kind === 'move' ? 'grabbing' : cropId ? 'move' : 'default' }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          onPointerLeave={() => setHover(null)} onDoubleClick={onDoubleClick} onWheel={onWheel} />
        <svg className="pointer-events-none absolute inset-0 overflow-visible" width={S(W)} height={S(H)} style={{ pointerEvents: 'none' }}>
          {showSafe && fmt?.safe && (
            <g fill="rgb(236 154 152 / 0.18)" stroke="#ec9a98" strokeDasharray="6 5" strokeWidth={1}>
              <rect x={0} y={0} width={S(W)} height={S(fmt.safe.top)} />
              <rect x={0} y={S(H - fmt.safe.bottom)} width={S(W)} height={S(fmt.safe.bottom)} />
              <rect x={S(fmt.safe.left)} y={S(fmt.safe.top)} width={S(W - fmt.safe.left - fmt.safe.right)} height={S(H - fmt.safe.top - fmt.safe.bottom)} fill="none" />
            </g>
          )}
          {showGrid && fmt?.gridCrop && (() => {
            const r = gridCropRect(W, H, fmt.gridCrop)
            return <rect x={S(r.x)} y={S(r.y)} width={S(r.w)} height={S(r.h)} fill="none" stroke="#5d4f86" strokeWidth={1.5} strokeDasharray="10 6" />
          })()}
          {hoverEl && <ElOutline e={hoverEl} s={scale} color="#ec9a98" />}
          {selected.map((e) => <ElOutline key={e.id} e={e} s={scale} color={e.locked ? '#8a5654' : '#ab706d'} dashed={e.locked || e.id === cropId} />)}
          {guides.v.map((x) => <line key={`v${x}`} x1={S(x)} x2={S(x)} y1={0} y2={S(H)} stroke="#e0598b" strokeWidth={1} />)}
          {guides.h.map((y) => <line key={`h${y}`} y1={S(y)} y2={S(y)} x1={0} x2={S(W)} stroke="#e0598b" strokeWidth={1} />)}
          {gesture?.kind === 'marquee' && (() => { const m = norm(gesture.start, gesture.cur); return <rect x={S(m.x)} y={S(m.y)} width={S(m.w)} height={S(m.h)} fill="rgb(248 187 185 / 0.15)" stroke="#ab706d" strokeDasharray="4 3" /> })()}
        </svg>
        {/* Handles */}
        {showHandles && !allLocked && !cropId && !editingId && (single ? (
          <Handles box={{ x: single.x, y: single.y, w: single.w, h: single.h }} rotation={single.rotation} s={scale}
            only={single.type === 'text' ? ['nw', 'ne', 'se', 'sw', 'e', 'w'] : undefined} rotate onStart={startHandle} />
        ) : selBox && selected.length > 1 ? (
          <Handles box={selBox} rotation={0} s={scale} only={['nw', 'ne', 'se', 'sw']} onStart={startHandle} />
        ) : null)}
        {single?.locked && selBox && (
          <div className="pointer-events-none absolute flex items-center gap-1 rounded-full bg-cocoa-deep px-2 py-0.5 text-[0.7rem] text-white" style={{ left: S(selBox.x), top: Math.max(0, S(selBox.y) - 24) }}>
            <Lock className="size-3" /> Locked
          </div>
        )}
        {cropId && <div className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-ink/80 px-3 py-1 text-[0.75rem] text-white">Drag to reposition · scroll to zoom · click outside when done</div>}
        {editing && <InlineText key={editing.id} el={editing} s={scale} onDone={(text) => {
          if (text !== editing.text) patchText(ed, editing.id, { text }, true)
          setEditingId(null)
        }} />}
      </div>
    </div>
  )
}

function resizeElement(e: DesignElement, handle: Handle, p: { x: number; y: number }, shift: boolean): DesignElement {
  const [sx, sy] = HANDLES[handle]
  const a = (e.rotation * Math.PI) / 180
  const cos = Math.cos(a), sin = Math.sin(a)
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2
  // pointer in element-local coords (origin = centre)
  const dx = p.x - cx, dy = p.y - cy
  const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos
  const ax = (-sx * e.w) / 2, ay = (-sy * e.h) / 2
  let w = sx ? Math.max(MIN, (lx - ax) * sx) : e.w
  let h = sy ? Math.max(MIN, (ly - ay) * sy) : e.h
  const keepAspect = sx && sy && (e.type !== 'shape' || shift)
  if (keepAspect) {
    const k = Math.max(w / e.w, h / e.h)
    w = Math.max(MIN, e.w * k)
    h = Math.max(MIN, e.h * k)
  }
  if (e.type === 'text') {
    if (sx && sy) {
      const k = w / e.w
      const n: TextEl = { ...e, w, size: Math.max(6, e.size * k), letterSpacing: e.letterSpacing * k, fitH: undefined, fitSize: undefined, bg: e.bg && { ...e.bg, padX: e.bg.padX * k, padY: e.bg.padY * k, radius: e.bg.radius * k } }
      h = textHeight(n)
      return place(n, w, h)
    }
    const n = { ...e, w }
    h = textHeight(n)
    return place(n, w, h)
  }
  return place(e, w, h)

  function place<T extends DesignElement>(el: T, nw: number, nh: number): T {
    // new centre: anchor stays put
    const clx = sx ? ax + (sx * nw) / 2 : 0
    const cly = sy ? ay + (sy * nh) / 2 : (e.type === 'text' ? (nh - e.h) / 2 : 0)
    const ncx = cx + clx * cos - cly * sin
    const ncy = cy + clx * sin + cly * cos
    return { ...el, w: nw, h: nh, x: ncx - nw / 2, y: ncy - nh / 2 }
  }
}

function ElOutline({ e, s, color, dashed }: { e: DesignElement; s: number; color: string; dashed?: boolean }) {
  return (
    <g transform={`translate(${(e.x + e.w / 2) * s} ${(e.y + e.h / 2) * s}) rotate(${e.rotation})`}>
      <rect x={(-e.w / 2) * s} y={(-e.h / 2) * s} width={e.w * s} height={e.h * s} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? '5 4' : undefined} />
    </g>
  )
}

function Handles({ box, rotation, s, only, rotate, onStart }: {
  box: Box; rotation: number; s: number; only?: Handle[]; rotate?: boolean; onStart: (ev: RPointerEvent, h: Handle | 'rotate') => void
}) {
  const cx = (box.x + box.w / 2) * s, cy = (box.y + box.h / 2) * s
  const hw = (box.w * s) / 2, hh = (box.h * s) / 2
  const list = (Object.keys(HANDLES) as Handle[]).filter((h) => !only || only.includes(h))
  return (
    <div className="absolute left-0 top-0" style={{ transform: `translate(${cx}px, ${cy}px) rotate(${rotation}deg)` }}>
      {list.map((h) => {
        const [x, y] = HANDLES[h]
        const side = x === 0 || y === 0
        return (
          <div key={h} role="presentation" onPointerDown={(e) => onStart(e, h)}
            className="absolute grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center" style={{ left: x * hw, top: y * hh, cursor: CURSOR[h], touchAction: 'none' }}>
            <span className={`block border-2 border-cocoa bg-white shadow ${side ? 'h-2.5 w-4 rounded-full' : 'size-3.5 rounded-full'}`} style={side && x !== 0 ? { width: 10, height: 16 } : undefined} />
          </div>
        )
      })}
      {rotate && (
        <div role="presentation" title="Rotate" onPointerDown={(e) => onStart(e, 'rotate')}
          className="absolute grid size-8 -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center" style={{ left: 0, top: -hh - 34, touchAction: 'none' }}>
          <span className="grid size-6 place-items-center rounded-full border-2 border-cocoa bg-white text-[0.8rem] text-cocoa shadow">↻</span>
        </div>
      )}
    </div>
  )
}

function InlineText({ el, s, onDone }: { el: TextEl; s: number; onDone: (text: string) => void }) {
  const [text, setText] = useState(el.text)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [])
  const h = textHeight({ ...el, text })
  const pad = el.bg ? { x: el.bg.padX, y: el.bg.padY } : { x: 0, y: 0 }
  return (
    <textarea ref={ref} value={text} aria-label="Edit text"
      onChange={(e) => setText(e.target.value)}
      onBlur={() => onDone(text)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur() }
        e.stopPropagation()
      }}
      className="absolute resize-none overflow-hidden border-0 bg-white/60 p-0 outline-2 outline-cocoa outline-dashed"
      style={{
        left: el.x * s, top: el.y * s, width: el.w * s, height: h * s,
        transform: `rotate(${el.rotation}deg)`, transformOrigin: 'center',
        padding: `${pad.y * s}px ${pad.x * s}px`,
        font: `${el.italic ? 'italic ' : ''}${el.weight} ${el.size * s}px "${el.font.family}"`,
        lineHeight: el.lineHeight, letterSpacing: el.letterSpacing * s, color: el.paint.color, textAlign: el.align,
        textTransform: el.uppercase ? 'uppercase' : 'none',
      }} />
  )
}

function norm(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
}
function intersects(a: Box, b: Box) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}
