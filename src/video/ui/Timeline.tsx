import { Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { MediaImage } from '../../components/ui'
import { getSfx } from '../sfx'
import { formatTime, segments, totalDuration } from '../timeline'
import type { VideoEditor } from '../useVideoEditor'
import { overlayName } from './OverlayPanel'

const PAD = 12

/**
 * Basic timeline: a ruler (click or drag to move the playhead), the clips in
 * order (drag to reorder), stickers & text as bars, and sound effects as
 * markers (drag to move).
 */
export function Timeline({ ed, time, seek }: { ed: VideoEditor; time: number; seek: (t: number) => void }) {
  const p = ed.project!
  const segs = segments(p.clips)
  const total = totalDuration(p.clips)
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [zoom, setZoom] = useState(1)
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const pps = Math.max(8, (width - PAD * 2) / Math.max(total, 3)) * zoom
  const inner = Math.max(width, total * pps + PAD * 2)
  const step = [0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => s * pps >= 56) ?? 60
  const tToX = (t: number) => PAD + t * pps
  const xToT = (e: { clientX: number }) => {
    const r = wrap.current!.getBoundingClientRect()
    return Math.max(0, Math.min(total, (e.clientX - r.left + wrap.current!.scrollLeft - PAD) / pps))
  }

  // Keep the playhead in view while playing.
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const x = tToX(time)
    if (x < el.scrollLeft + 20 || x > el.scrollLeft + el.clientWidth - 20) el.scrollLeft = Math.max(0, x - el.clientWidth / 3)
  }, [time])

  const scrub = (e: RPointerEvent) => {
    if (e.button !== 0) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    seek(xToT(e))
    const move = (ev: PointerEvent) => seek(xToT(ev))
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  /** Drags a marker/bar horizontally; `apply` receives the time delta. */
  const dragItem = (e: RPointerEvent, apply: (dt: number) => void, onClick: () => void) => {
    e.stopPropagation()
    if (e.button !== 0) return
    const t0 = xToT(e)
    let moved = false
    const move = (ev: PointerEvent) => {
      const dt = xToT(ev) - t0
      if (!moved && Math.abs(dt * pps) < 4) return
      moved = true
      apply(dt)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      if (!moved) onClick()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const moveClip = (from: number, to: number) => {
    if (from === to) return
    ed.update((d) => {
      const clips = [...d.clips]
      const [c] = clips.splice(from, 1)
      clips.splice(to, 0, c)
      return { ...d, clips }
    })
  }

  return (
    <div className="shrink-0 border-t border-cocoa/10 bg-paper">
      <div className="flex items-center gap-2 px-3 pt-1.5 text-[0.72rem] text-ink-soft">
        <span className="font-display tabular-nums text-cocoa-deep">{formatTime(time)} / {formatTime(total)}</span>
        <span className="hidden sm:inline">· click the ruler to jump · drag clips to reorder</span>
        <div className="ml-auto flex items-center gap-0.5">
          <button type="button" aria-label="Zoom out timeline" className="grid size-7 place-items-center rounded-full hover:bg-petal disabled:opacity-30" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z / 1.6))}><Minus className="size-3.5" /></button>
          <button type="button" aria-label="Zoom in timeline" className="grid size-7 place-items-center rounded-full hover:bg-petal disabled:opacity-30" disabled={zoom >= 16} onClick={() => setZoom((z) => Math.min(16, z * 1.6))}><Plus className="size-3.5" /></button>
        </div>
      </div>
      <div ref={wrap} className="relative overflow-x-auto overflow-y-hidden pb-2" aria-label="Timeline">
        <div className="relative" style={{ width: inner }}>
          {/* Ruler */}
          <div className="relative h-6 cursor-pointer touch-none select-none" onPointerDown={scrub}>
            {Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step).map((t) => (
              <div key={t} className={`absolute top-0 h-full border-l border-cocoa/20 ${t === 0 ? "pl-3" : "pl-1"} text-[0.62rem] text-ink-soft`} style={{ left: tToX(t) }}>{formatTime(t, step < 1 ? 1 : 0)}</div>
            ))}
          </div>
          {/* Clips */}
          <div className="relative h-14 touch-none" onPointerDown={scrub}>
            {segs.map((s) => {
              const active = ed.selection?.kind === 'clip' && ed.selection.id === s.clip.id
              return (
                <div key={s.clip.id} draggable
                  onDragStart={(e) => { setDragFrom(s.index); e.dataTransfer.effectAllowed = 'move' }}
                  onDragOver={(e) => { if (dragFrom !== null) e.preventDefault() }}
                  onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) moveClip(dragFrom, s.index); setDragFrom(null) }}
                  onDragEnd={() => setDragFrom(null)}
                  onPointerDown={(e) => { e.stopPropagation(); ed.setSelection({ kind: 'clip', id: s.clip.id }); seek(Math.max(s.start, Math.min(s.start + s.length - 0.01, xToT(e)))) }}
                  role="button" tabIndex={0} aria-label={`Clip ${s.index + 1}: ${s.clip.name}, ${s.length.toFixed(1)} seconds`} aria-pressed={active}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ed.setSelection({ kind: 'clip', id: s.clip.id }) } }}
                  className={`absolute top-0 flex h-full cursor-grab overflow-hidden rounded-xl ring-2 ring-inset active:cursor-grabbing ${active ? 'ring-cocoa' : 'ring-paper'} ${dragFrom === s.index ? 'opacity-50' : ''}`}
                  style={{ left: tToX(s.start), width: Math.max(6, s.length * pps) }}>
                  <MediaImage id={s.clip.mediaId} className="pointer-events-none absolute inset-0 size-full opacity-90" />
                  <span className="pointer-events-none relative m-1 self-end truncate rounded-full bg-paper/90 px-1.5 text-[0.62rem] text-cocoa-deep">
                    {s.index + 1}{s.clip.speed !== 1 ? ` · ${s.clip.speed}×` : ''}
                  </span>
                </div>
              )
            })}
            {!segs.length && <div className="absolute inset-x-3 inset-y-1 grid place-items-center rounded-xl border-2 border-dashed border-cocoa/20 text-[0.8rem] text-ink-soft">Your clips will line up here</div>}
          </div>
          {/* Stickers & text */}
          {p.overlays.length > 0 && (
            <div className="relative mt-1" style={{ height: Math.min(4, p.overlays.length) * 20 }}>
              {p.overlays.map((o, i) => {
                const end = o.end ?? total
                const active = ed.selection?.kind === 'overlay' && ed.selection.id === o.id
                return (
                  <div key={o.id} role="button" tabIndex={0} aria-label={`Overlay ${overlayName(o)}`} aria-pressed={active}
                    onPointerDown={(e) => {
                      const s0 = o.start
                      const e0 = o.end
                      dragItem(e, (dt) => {
                        const len = (e0 ?? total) - s0
                        const start = Math.max(0, Math.min(total - len, s0 + dt))
                        ed.update((d) => ({ ...d, overlays: d.overlays.map((x) => (x.id === o.id ? { ...x, start, end: e0 === null ? null : start + len } : x)) }), true)
                      }, () => ed.setSelection({ kind: 'overlay', id: o.id }))
                    }}
                    onKeyDown={(e) => { if (e.key === 'Enter') ed.setSelection({ kind: 'overlay', id: o.id }) }}
                    className={`absolute h-[17px] cursor-grab touch-none truncate rounded-full px-2 text-[0.6rem] leading-[17px] ${active ? 'bg-cocoa text-white' : 'bg-lavender text-cocoa-deep'}`}
                    style={{ left: tToX(o.start), width: Math.max(14, (end - o.start) * pps), top: (i % 4) * 20 }}>
                    {overlayName(o)}
                  </div>
                )
              })}
            </div>
          )}
          {/* Sound effects */}
          {p.sounds.length > 0 && (
            <div className="relative mt-1 h-6">
              {p.sounds.map((s) => {
                const active = ed.selection?.kind === 'sound' && ed.selection.id === s.id
                const def = getSfx(s.effect)
                return (
                  <div key={s.id} role="button" tabIndex={0} aria-label={`Sound ${def?.name ?? s.effect} at ${formatTime(s.at)}`} aria-pressed={active}
                    onPointerDown={(e) => {
                      const a0 = s.at
                      dragItem(e, (dt) => ed.update((d) => ({ ...d, sounds: d.sounds.map((x) => (x.id === s.id ? { ...x, at: Math.max(0, Math.min(total, a0 + dt)) } : x)) }), true),
                        () => ed.setSelection({ kind: 'sound', id: s.id }))
                    }}
                    title={def?.name}
                    className={`absolute top-0 flex h-6 cursor-grab touch-none items-center gap-0.5 rounded-full px-1.5 text-[0.62rem] ${active ? 'bg-cocoa text-white' : 'bg-butter text-cocoa-deep'}`}
                    style={{ left: tToX(s.at) - 2, width: Math.max(22, (def?.length ?? 0.3) * pps) }}>
                    <span aria-hidden>{def?.emoji ?? '♪'}</span>
                  </div>
                )
              })}
            </div>
          )}
          {/* Playhead */}
          <div className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-rose" style={{ left: tToX(Math.min(time, total)) }}>
            <div className="absolute -left-1.5 -top-0.5 size-3.5 rounded-full bg-rose ring-2 ring-paper" />
          </div>
        </div>
      </div>
    </div>
  )
}
