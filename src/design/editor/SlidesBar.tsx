import { ChevronLeft, ChevronRight, Copy, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useConfirm, useToast } from '../../components/feedback'
import { renderToCanvas } from '../render'
import type { Page } from '../types'
import { addSlide, deleteSlide, duplicateSlide, MAX_SLIDES, moveSlide } from './actions'
import type { Editor } from './useDesignEditor'

/** Small live preview of one slide; re-rendered shortly after it changes. */
function SlideThumb({ page, w, h }: { page: Page; w: number; h: number }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const t = setTimeout(async () => {
      const c = await renderToCanvas(page, w, h, { placeholders: true, maxSide: 160 })
      if (!alive) return
      const u = c.toDataURL('image/webp', 0.8)
      c.width = c.height = 0
      setUrl(u)
    }, 350)
    return () => { alive = false; clearTimeout(t) }
  }, [page, w, h])
  return url ? <img src={url} alt="" className="size-full object-cover" draggable={false} /> : <div className="skeleton size-full" />
}

/**
 * Slides of a carousel (or any multi-page design): select, add, duplicate,
 * reorder by drag or arrows, delete. Each slide is edited independently.
 */
export function SlidesBar({ ed, label = 'Slides' }: { ed: Editor; label?: string }) {
  const d = ed.design!
  const confirm = useConfirm()
  const toast = useToast()
  const [drag, setDrag] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const n = d.pages.length
  const full = n >= MAX_SLIDES
  const ratio = d.width / d.height

  async function remove(i: number) {
    if (d.pages[i].elements.length && !(await confirm({ title: `Delete slide ${i + 1}?`, message: 'You can bring it back with Undo (Ctrl+Z).', confirmLabel: 'Delete slide', danger: true }))) return
    deleteSlide(ed, i)
  }

  return (
    <div className="flex shrink-0 items-center gap-2 border-t border-cocoa/10 bg-paper px-3 py-2" aria-label={label}>
      <span className="hidden shrink-0 font-display text-[0.75rem] text-ink-soft sm:block">{label}<br /><span className="tabular-nums">{n}/{MAX_SLIDES}</span></span>
      <ol className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1">
        {d.pages.map((p, i) => {
          const active = i === ed.pageIndex
          return (
            <li key={p.id} className="group relative shrink-0"
              draggable onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = 'move' }}
              onDragOver={(e) => { if (drag !== null) { e.preventDefault(); setOver(i) } }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); if (drag !== null) moveSlide(ed, drag, i); setDrag(null); setOver(null) }}
              onDragEnd={() => { setDrag(null); setOver(null) }}>
              <button type="button" aria-label={`Slide ${i + 1}`} aria-current={active} onClick={() => { ed.setPageIndex(i); ed.setSelection([]) }}
                className={`block h-16 overflow-hidden rounded-lg bg-cream ring-2 transition sm:h-20 ${active ? 'ring-cocoa' : 'ring-transparent hover:ring-cocoa/30'} ${over === i && drag !== i ? 'translate-x-1 ring-rose' : ''}`}
                style={{ aspectRatio: `${ratio}` }}>
                <SlideThumb page={p} w={d.width} h={d.height} />
              </button>
              <span className={`absolute left-1 top-1 rounded-full px-1.5 text-[0.62rem] font-semibold ${active ? 'bg-cocoa text-white' : 'bg-paper/90 text-cocoa-deep'}`}>{i + 1}</span>
            </li>
          )
        })}
        <li className="shrink-0">
          <button type="button" disabled={full} onClick={() => { if (!addSlide(ed, ed.pageIndex)) toast(`Instagram carousels hold up to ${MAX_SLIDES} slides`, 'info') }}
            title={full ? `Up to ${MAX_SLIDES} slides` : 'Add a blank slide after this one'}
            className="grid h-16 place-items-center rounded-lg border-2 border-dashed border-cocoa/30 text-cocoa transition hover:bg-petal/60 disabled:opacity-40 sm:h-20" style={{ aspectRatio: `${ratio}` }}>
            <Plus className="size-5" /><span className="sr-only">Add slide</span>
          </button>
        </li>
      </ol>
      <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-cream p-0.5 ring-1 ring-cocoa/10" role="group" aria-label={`Slide ${ed.pageIndex + 1} actions`}>
        <button type="button" className="rounded-full p-1.5 hover:bg-petal disabled:opacity-30" aria-label="Move slide left" title="Move slide left" disabled={ed.pageIndex === 0} onClick={() => moveSlide(ed, ed.pageIndex, ed.pageIndex - 1)}><ChevronLeft className="size-4" /></button>
        <button type="button" className="rounded-full p-1.5 hover:bg-petal disabled:opacity-30" aria-label="Move slide right" title="Move slide right" disabled={ed.pageIndex === n - 1} onClick={() => moveSlide(ed, ed.pageIndex, ed.pageIndex + 1)}><ChevronRight className="size-4" /></button>
        <button type="button" className="rounded-full p-1.5 hover:bg-petal disabled:opacity-30" aria-label="Duplicate slide" title="Duplicate slide" disabled={full} onClick={() => duplicateSlide(ed, ed.pageIndex)}><Copy className="size-4" /></button>
        <button type="button" className="rounded-full p-1.5 text-danger hover:bg-petal disabled:opacity-30" aria-label="Delete slide" title="Delete slide" disabled={n <= 1} onClick={() => remove(ed.pageIndex)}><Trash2 className="size-4" /></button>
      </div>
    </div>
  )
}
