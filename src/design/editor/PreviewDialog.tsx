import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Modal } from '../../components/ui'
import { getFormat, gridCropRect } from '../formats'
import { renderToCanvas } from '../render'
import type { Design } from '../types'

/** Renders every slide once per opening (one at a time, so phones stay responsive). */
function useSlideUrls(open: boolean, design: Design) {
  const [urls, setUrls] = useState<(string | null)[]>([])
  useEffect(() => {
    if (!open) return
    let alive = true
    const made: string[] = []
    setUrls(design.pages.map(() => null))
    ;(async () => {
      for (const [i, p] of design.pages.entries()) {
        const c = await renderToCanvas(p, design.width, design.height, { placeholders: false, maxSide: 1080 })
        const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.9))
        c.width = c.height = 0
        if (!alive || !blob) return
        const u = URL.createObjectURL(blob)
        made.push(u)
        setUrls((prev) => prev.map((x, j) => (j === i ? u : x)))
      }
    })()
    return () => { alive = false; made.forEach((u) => URL.revokeObjectURL(u)); setUrls([]) }
  }, [open, design])
  return urls
}

/**
 * Preview: swipe through carousel slides; see what Instagram's interface
 * covers on Stories and Reels, and how the post crops on the profile grid.
 */
export function PreviewDialog({ open, onClose, design, pageIndex }: { open: boolean; onClose: () => void; design: Design; pageIndex: number }) {
  const urls = useSlideUrls(open, design)
  const [i, setI] = useState(pageIndex)
  const [showUi, setShowUi] = useState(true)
  const swipe = useRef<number | null>(null)
  const n = design.pages.length
  useEffect(() => { if (open) setI(Math.min(pageIndex, n - 1)) }, [open, pageIndex, n])
  useEffect(() => {
    if (!open || n < 2) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setI((v) => Math.min(n - 1, v + 1))
      if (e.key === 'ArrowLeft') setI((v) => Math.max(0, v - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, n])

  const fmt = getFormat(design.formatId)
  const safe = fmt?.safe
  const crop = fmt?.gridCrop ? gridCropRect(design.width, design.height, fmt.gridCrop) : null
  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  const url = urls[i]
  const cover = urls[0]
  const isReel = design.formatId === 'reel-cover'

  return (
    <Modal open={open} onClose={onClose} title={n > 1 ? `Preview · ${n} slides` : 'Preview'} size="lg">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start sm:justify-center">
        <figure className="w-full max-w-sm">
          <div className="relative select-none overflow-hidden rounded-xl bg-cream shadow-soft" style={{ aspectRatio: `${design.width}/${design.height}` }}
            onPointerDown={(e) => { swipe.current = e.clientX }}
            onPointerUp={(e) => {
              if (swipe.current === null) return
              const dx = e.clientX - swipe.current
              swipe.current = null
              if (dx < -40) setI((v) => Math.min(n - 1, v + 1))
              if (dx > 40) setI((v) => Math.max(0, v - 1))
            }}>
            {url ? <img src={url} alt={`Slide ${i + 1}`} className="absolute inset-0 size-full" draggable={false} /> : <div className="skeleton absolute inset-0" />}
            {safe && showUi && (
              <>
                <div className="absolute inset-x-0 top-0 flex items-end justify-center bg-ink/35 pb-1 text-[0.65rem] font-semibold text-white" style={{ height: pct(safe.top, design.height) }}>
                  {isReel ? 'Reel header' : 'Progress bar & profile'}
                </div>
                <div className="absolute inset-x-0 bottom-0 flex items-start justify-center bg-ink/35 pt-1 text-[0.65rem] font-semibold text-white" style={{ height: pct(safe.bottom, design.height) }}>
                  {isReel ? 'Caption & audio' : 'Reply bar'}
                </div>
                {safe.right > 80 && (
                  <div className="absolute right-0 flex items-center justify-center bg-ink/25 text-[0.6rem] font-semibold text-white [writing-mode:vertical-rl]"
                    style={{ width: pct(safe.right, design.width), top: pct(safe.top, design.height), bottom: pct(safe.bottom, design.height) }}>Like · comment · share</div>
                )}
              </>
            )}
            {n > 1 && (
              <>
                <button type="button" aria-label="Previous slide" disabled={i === 0} onClick={() => setI(i - 1)} className="absolute left-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-paper/90 shadow-soft disabled:opacity-0"><ChevronLeft className="size-5" /></button>
                <button type="button" aria-label="Next slide" disabled={i === n - 1} onClick={() => setI(i + 1)} className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-paper/90 shadow-soft disabled:opacity-0"><ChevronRight className="size-5" /></button>
                <span className="absolute right-2 top-2 rounded-full bg-ink/60 px-2 py-0.5 text-[0.7rem] text-white">{i + 1}/{n}</span>
              </>
            )}
          </div>
          {n > 1 && (
            <div className="mt-2 flex justify-center gap-1.5" role="tablist" aria-label="Slides">
              {design.pages.map((p, j) => <button key={p.id} type="button" role="tab" aria-selected={j === i} aria-label={`Slide ${j + 1}`} onClick={() => setI(j)} className={`size-2 rounded-full transition ${j === i ? 'w-4 bg-cocoa' : 'bg-cocoa/25'}`} />)}
            </div>
          )}
          <figcaption className="mt-2 text-center text-[0.78rem] text-ink-soft">
            {fmt ? fmt.label : 'Custom'} · {design.width}×{design.height}{n > 1 ? ' · swipe or use ← →' : ''}
          </figcaption>
          {safe && (
            <label className="mt-2 flex items-center justify-center gap-2 text-[0.8rem] text-ink-soft">
              <input type="checkbox" checked={showUi} onChange={(e) => setShowUi(e.target.checked)} className="accent-[#ab706d]" />
              Show where Instagram's buttons cover the image
            </label>
          )}
        </figure>
        {crop && (
          <figure className="w-40">
            <div className="overflow-hidden rounded-md bg-cream shadow-soft" style={{ aspectRatio: `${crop.w}/${crop.h}` }}>
              {cover && <img src={cover} alt="" className="max-w-none" style={{ width: `${(design.width / crop.w) * 100}%`, marginLeft: `${-(crop.x / crop.w) * 100}%`, marginTop: `${-(crop.y / crop.w) * 100}%` }} />}
            </div>
            <figcaption className="mt-2 text-center text-[0.78rem] text-ink-soft">On your profile grid{n > 1 ? ' (slide 1)' : ''}</figcaption>
          </figure>
        )}
      </div>
    </Modal>
  )
}
