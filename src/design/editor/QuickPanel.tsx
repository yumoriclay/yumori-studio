import { Download, Eye, ImagePlus, LayoutTemplate, RotateCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, MediaImage, Modal } from '../../components/ui'
import type { ID } from '../../db/types'
import { getFormat, gridCropRect } from '../formats'
import { renderToCanvas } from '../render'
import { getTemplate } from '../templates'
import type { Design, DesignElement, ImageEl, PhotoFit, TextEl } from '../types'
import { typeIntoSlot } from './actions'
import { Segmented, Slider } from './controls'
import { ProductLink } from './ProductLink'
import type { Editor } from './useDesignEditor'

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-cocoa/10 px-4 py-4 last:border-0">
      <h3 className="mb-3 flex items-center gap-2 font-display text-[0.95rem] text-cocoa-deep">
        <span className="grid size-6 place-items-center rounded-full bg-cocoa text-[0.75rem] text-white">{n}</span>{title}
      </h3>
      <div className="space-y-3">{children}</div>
    </section>
  )
}

/**
 * Template-based quick designer: template → product → photos → text → preview → export.
 * Everything here edits the same design as the full editor.
 */
export function QuickPanel({ ed, onChangeTemplate, onPickPhoto, onPreview, onExport }: {
  ed: Editor; onChangeTemplate: () => void; onPickPhoto: (id: ID) => void; onPreview: () => void; onExport: () => void
}) {
  const d = ed.design!
  const page = ed.page!
  const t = d.templateId ? getTemplate(d.templateId) : null
  const photos = page.elements.filter((e): e is ImageEl => e.type === 'image' && (!!e.slot || e.source?.kind === 'product' || e.source?.kind === 'upload'))
  const labelled = page.elements.filter((e): e is TextEl => e.type === 'text' && (!!e.label || !!e.binding))
  const texts = labelled.length ? labelled : page.elements.filter((e): e is TextEl => e.type === 'text')
  const setImg = (id: ID, p: Partial<ImageEl>) => ed.updateElements([id], (x) => ({ ...x, ...p }) as DesignElement)
  const live = (fn: (v: number) => void) => ({ onChange: (v: number) => { ed.beginGesture(); fn(v) }, onCommit: ed.endGesture })

  return (
    <div>
      <Step n={1} title="Template">
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-cream px-3 py-2.5 ring-1 ring-cocoa/10">
          <span className="min-w-0 truncate text-[0.88rem]">{t ? t.name : d.templateId ? 'My template' : 'Blank design'}</span>
          <Button size="sm" variant="soft" icon={<LayoutTemplate className="size-3.5" />} onClick={onChangeTemplate}>Change</Button>
        </div>
      </Step>
      <Step n={2} title="Product">
        <ProductLink ed={ed} />
      </Step>
      <Step n={3} title="Photos">
        {photos.length === 0 && <p className="text-[0.82rem] text-ink-soft">This page has no photo frames. Add one from Elements → Photo frames in the full editor.</p>}
        {photos.map((e) => (
          <div key={e.id} className="space-y-2.5 rounded-2xl bg-cream p-3 ring-1 ring-cocoa/10">
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => ed.setSelection([e.id])} className="shrink-0" aria-label={`Select ${e.slot?.label ?? 'photo'}`}>
                <MediaImage id={e.mediaId} className="size-14 rounded-xl" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-[0.85rem] text-cocoa-deep">{e.slot?.label ?? e.name ?? 'Photo'}</div>
                <button type="button" onClick={() => onPickPhoto(e.id)} className="inline-flex items-center gap-1 text-[0.78rem] text-cocoa hover:underline"><ImagePlus className="size-3.5" />{e.mediaId ? 'Replace photo' : 'Choose photo'}</button>
              </div>
            </div>
            {e.mediaId && (<>
              <Segmented<PhotoFit> label="Photo placement" value={e.fit} onChange={(fit) => setImg(e.id, { fit, crop: fit === 'manual' ? e.crop : { zoom: 1, ox: 0, oy: 0 } })} options={[
                { value: 'contain', label: 'Auto Fit', title: 'Whole photo visible' }, { value: 'cover', label: 'Auto Crop', title: 'Fill the frame' }, { value: 'manual', label: 'Manual', title: 'Zoom & move' },
              ]} />
              {e.fit === 'manual' && (
                <div className="space-y-1.5">
                  <Slider label="Zoom" min={1} max={5} step={0.01} value={e.crop.zoom} {...live((zoom) => setImg(e.id, { crop: { ...e.crop, zoom } }))} />
                  <Slider label="Left / right" min={-100} max={100} value={Math.round(e.crop.ox * 100)} {...live((v) => setImg(e.id, { crop: { ...e.crop, ox: v / 100 } }))} />
                  <Slider label="Up / down" min={-100} max={100} value={Math.round(e.crop.oy * 100)} {...live((v) => setImg(e.id, { crop: { ...e.crop, oy: v / 100 } }))} />
                  <p className="text-[0.72rem] text-ink-soft">Or double-click the photo on the canvas and drag it.</p>
                </div>
              )}
              <Button size="sm" variant="ghost" icon={<RotateCw className="size-3.5" />} onClick={() => setImg(e.id, { turn: (((e.turn + 90) % 360) as ImageEl['turn']) })}>Rotate 90°</Button>
            </>)}
          </div>
        ))}
      </Step>
      <Step n={4} title="Text">
        {texts.length === 0 && <p className="text-[0.82rem] text-ink-soft">No text on this page.</p>}
        {texts.map((e) => (
          <label key={e.id} className="block">
            <span className="label">{e.label ?? (e.binding ? e.binding.replace('product.', '') : 'Text')}{e.binding && e.overridden && <span className="ml-1 text-[0.68rem] font-normal text-[#6f5fa6]">· edited</span>}</span>
            <textarea className="field min-h-[2.75rem] text-[0.9rem]" rows={e.text.includes('\n') || e.text.length > 40 ? 3 : 1} value={e.text}
              onFocus={() => ed.setSelection([e.id])} onChange={(ev) => typeIntoSlot(ed, e.id, ev.target.value)} />
          </label>
        ))}
      </Step>
      <Step n={5} title="Preview & export">
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" icon={<Eye className="size-4" />} onClick={onPreview}>Preview</Button>
          <Button icon={<Download className="size-4" />} onClick={onExport}>Export</Button>
        </div>
      </Step>
    </div>
  )
}

/** Full-size preview, plus how it crops on the profile grid. */
export function PreviewDialog({ open, onClose, design, pageIndex }: { open: boolean; onClose: () => void; design: Design; pageIndex: number }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    let alive = true, made: string | null = null
    renderToCanvas(design.pages[pageIndex], design.width, design.height, { placeholders: false, maxSide: 1400 }).then((c) => c.toBlob((b) => {
      if (!b || !alive) return
      made = URL.createObjectURL(b)
      setUrl(made)
    }, 'image/png'))
    return () => { alive = false; if (made) URL.revokeObjectURL(made); setUrl(null) }
  }, [open, design, pageIndex])
  const fmt = getFormat(design.formatId)
  const crop = fmt?.gridCrop ? gridCropRect(design.width, design.height, fmt.gridCrop) : null
  return (
    <Modal open={open} onClose={onClose} title="Preview" size="lg">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start sm:justify-center">
        <figure className="w-full max-w-sm">
          {url ? <img src={url} alt="Design preview" className="w-full rounded-xl shadow-soft" /> : <div className="skeleton rounded-xl" style={{ aspectRatio: `${design.width}/${design.height}` }} />}
          <figcaption className="mt-2 text-center text-[0.78rem] text-ink-soft">In the feed · {design.width}×{design.height}</figcaption>
        </figure>
        {crop && url && (
          <figure className="w-40">
            <div className="overflow-hidden rounded-md shadow-soft" style={{ aspectRatio: `${crop.w}/${crop.h}` }}>
              <img src={url} alt="" className="max-w-none" style={{ width: `${(design.width / crop.w) * 100}%`, marginLeft: `${-(crop.x / crop.w) * 100}%`, marginTop: `${-(crop.y / crop.w) * 100}%` }} />
            </div>
            <figcaption className="mt-2 text-center text-[0.78rem] text-ink-soft">On your profile grid</figcaption>
          </figure>
        )}
      </div>
    </Modal>
  )
}
