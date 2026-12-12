import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, Download } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../../components/feedback'
import { Button, Field, Modal, ProgressBar } from '../../components/ui'
import { db } from '../../db/db'
import { downloadBlob } from '../../lib/backup'
import { createZip } from '../../lib/zip'
import { formatBytes } from '../../lib/media'
import { newImage } from '../elements'
import { MAX_SIZE } from '../formats'
import { canvasToBlob, releaseImages, renderToCanvas } from '../render'
import { activeBrandStyle } from '../store'
import type { Design, ExportRecord, Page } from '../types'

type Fmt = 'png' | 'jpg'

export function safeFileName(s: string) {
  return s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 80) || 'yumori-design'
}

/** Scales the user can pick, never above MAX_SIZE on the longest side. */
export function exportScales(w: number, h: number) {
  const max = MAX_SIZE / Math.max(w, h)
  return [0.5, 1, 2].map((s) => ({ s, ok: s <= max + 1e-9 }))
}

/** Photos that would be shown larger than their real resolution (would look soft). */
async function softPhotos(pages: Page[], scale: number) {
  const out: string[] = []
  for (const p of pages) for (const e of p.elements) {
    if (e.type !== 'image' || !e.mediaId || e.hidden) continue
    const m = await db.media.get(e.mediaId)
    if (!m?.width || !m.height || m.type === 'image/svg+xml') continue
    const need = Math.max(e.w * scale * (e.fit === 'manual' ? e.crop.zoom : 1) / m.width, e.h * scale / m.height)
    if (need > 1.6) out.push(e.name || e.slot?.label || m.name)
  }
  return [...new Set(out)]
}

type Pack = 'zip' | 'files' | 'current'

export function slideFileName(base: string, i: number, total: number, ext: string) {
  return total > 1 ? `${base}-${String(i + 1).padStart(2, '0')}.${ext}` : `${base}.${ext}`
}

export function ExportDialog({ open, onClose, design, pageIndex = 0, onExported }: { open: boolean; onClose: () => void; design: Design; pageIndex?: number; onExported: (r: ExportRecord) => void }) {
  const toast = useToast()
  const [fmt, setFmt] = useState<Fmt>('png')
  const [scale, setScale] = useState(1)
  const [quality, setQuality] = useState(92)
  const [transparent, setTransparent] = useState(false)
  const [watermark, setWatermark] = useState(false)
  const [name, setName] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [soft, setSoft] = useState<string[]>([])
  const [pack, setPack] = useState<Pack>('zip')
  const abort = useRef<AbortController | null>(null)
  const style = useLiveQuery(async () => (await activeBrandStyle()) ?? null, [])
  const wmAsset = useLiveQuery(() => (style?.watermarkAssetId ? db.assets.get(style.watermarkAssetId) : undefined), [style?.watermarkAssetId])

  useEffect(() => { if (open) { setName(safeFileName(design.name)); setProgress(null) } }, [open, design.name])
  useEffect(() => { if (open) softPhotos(design.pages, scale).then(setSoft) }, [open, design.pages, scale])

  const scales = exportScales(design.width, design.height)
  const outW = Math.round(design.width * scale), outH = Math.round(design.height * scale)
  const emptySlots = useMemo(() => design.pages.reduce((n, p) => n + p.elements.filter((e) => e.type === 'image' && !e.mediaId && !e.hidden).length, 0), [design.pages])
  const multi = design.pages.length > 1

  async function run() {
    const ctrl = new AbortController()
    abort.current = ctrl
    setProgress(0)
    const base = safeFileName(name)
    const indexes = multi && pack !== 'current' ? design.pages.map((_, i) => i) : [multi ? pageIndex : 0]
    const ext = fmt
    const files: { name: string; data: Blob }[] = []
    try {
      let wmPage: ((p: Page) => Page) | null = null
      if (watermark && wmAsset) {
        const m = await db.media.get(wmAsset.mediaId)
        const ratio = m?.width && m.height ? m.width / m.height : 3
        const w = design.width * 0.26, h = w / ratio, pad = design.width * 0.04
        wmPage = (p) => ({ ...p, elements: [...p.elements, newImage(wmAsset.mediaId, design.width - w - pad, design.height - h - pad, w, h, { fit: 'contain', opacity: 0.7 })] })
      }
      for (const [k, i] of indexes.entries()) {
        if (ctrl.signal.aborted) throw new DOMException('Cancelled', 'AbortError')
        const page = wmPage ? wmPage(design.pages[i]) : design.pages[i]
        const c = await renderToCanvas(page, design.width, design.height, { scale, quality: 'full', placeholders: false, transparent: fmt === 'png' && transparent })
        if (c.width !== outW || c.height !== outH) throw new Error('This device could not create an image that large. Try a smaller size.')
        let blob: Blob
        if (fmt === 'jpg') {
          // JPG has no transparency: flatten onto white so empty areas aren't black.
          const flat = document.createElement('canvas')
          flat.width = c.width; flat.height = c.height
          const fctx = flat.getContext('2d')!
          fctx.fillStyle = '#ffffff'; fctx.fillRect(0, 0, flat.width, flat.height); fctx.drawImage(c, 0, 0)
          c.width = c.height = 0
          blob = await canvasToBlob(flat, 'image/jpeg', quality / 100)
          flat.width = flat.height = 0
        } else {
          blob = await canvasToBlob(c, 'image/png')
          c.width = c.height = 0
        }
        const fileName = slideFileName(base, i, indexes.length > 1 ? design.pages.length : 1, ext)
        if (indexes.length > 1 && pack === 'zip') files.push({ name: fileName, data: blob })
        else {
          downloadBlob(blob, fileName)
          await new Promise((r) => setTimeout(r, 150)) // let the browser start each download
        }
        setProgress((k + 1) / (indexes.length + (files.length ? 0.5 : 0)))
        // Free full-size photos between slides to keep memory low on phones.
        if (indexes.length > 2) releaseImages('full')
      }
      if (files.length) {
        const zip = await createZip(files, undefined, ctrl.signal)
        downloadBlob(zip, `${base}.zip`)
      }
      const fileName = files.length ? `${base}.zip` : slideFileName(base, indexes[0], indexes.length > 1 ? design.pages.length : 1, ext)
      onExported({ at: Date.now(), format: files.length ? 'zip' : fmt, width: outW, height: outH, fileName })
      toast(indexes.length > 1 ? `Exported ${indexes.length} slides (${outW}×${outH} ${fmt.toUpperCase()})${files.length ? ' as a ZIP' : ''}` : `Exported ${outW}×${outH} ${fmt.toUpperCase()}`)
      onClose()
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') toast('Export cancelled', 'info')
      else toast(e instanceof Error ? e.message : 'Export failed', 'error')
    } finally {
      releaseImages('full') // free full-resolution photos
      abort.current = null
      setProgress(null)
    }
  }

  const estimate = fmt === 'png' ? outW * outH * (transparent ? 1.6 : 1.3) : outW * outH * (quality / 100) * 0.45

  return (
    <Modal open={open} onClose={() => progress === null && onClose()} title={multi ? "Export carousel" : "Export image"} size="sm"
      footer={<>
        {progress !== null
          ? <Button variant="ghost" onClick={() => abort.current?.abort()}>Stop export</Button>
          : <Button variant="ghost" onClick={onClose}>Cancel</Button>}
        <Button icon={<Download className="size-4" />} loading={progress !== null} onClick={run} data-autofocus>
          {multi && pack === 'zip' ? 'Download ZIP' : multi && pack === 'files' ? `Download ${design.pages.length} files` : `Download ${fmt.toUpperCase()}`}
        </Button>
      </>}>
      <div className="space-y-4">
        {multi && (
          <Field label={`${design.pages.length} slides`}>
            <div className="grid gap-1.5">
              {([['zip', 'All slides in one ZIP', 'Best for carousels — numbered in order'], ['files', 'All slides as separate files', 'One download per slide'], ['current', `Only slide ${pageIndex + 1}`, 'The slide you are editing']] as [Pack, string, string][]).map(([v, t, d]) => (
                <label key={v} className={`flex cursor-pointer items-start gap-2.5 rounded-2xl px-3 py-2 ring-1 ${pack === v ? 'bg-petal ring-cocoa' : 'bg-cream ring-cocoa/10'}`}>
                  <input type="radio" name="pack" checked={pack === v} onChange={() => setPack(v)} className="mt-1 accent-[#ab706d]" />
                  <span><span className="block font-display text-[0.88rem] text-cocoa-deep">{t}</span><span className="block text-[0.72rem] text-ink-soft">{d}</span></span>
                </label>
              ))}
            </div>
          </Field>
        )}
        <Field label="File type">
          <div className="grid grid-cols-2 gap-2">
            {(['png', 'jpg'] as Fmt[]).map((f) => (
              <button key={f} type="button" aria-pressed={fmt === f} onClick={() => setFmt(f)} className={`rounded-2xl p-3 text-left ring-1 transition ${fmt === f ? 'bg-petal ring-cocoa' : 'bg-cream ring-cocoa/10'}`}>
                <div className="font-display text-cocoa-deep">{f.toUpperCase()}</div>
                <div className="text-[0.72rem] text-ink-soft">{f === 'png' ? 'Sharpest · supports transparency' : 'Smaller file · great for photos'}</div>
              </button>
            ))}
          </div>
        </Field>
        <Field label="Size">
          <div className="grid grid-cols-3 gap-2">
            {scales.map(({ s, ok }) => (
              <button key={s} type="button" disabled={!ok} aria-pressed={scale === s} onClick={() => setScale(s)} title={ok ? '' : `Larger than ${MAX_SIZE}px`}
                className={`rounded-2xl px-2 py-2 text-center ring-1 transition disabled:opacity-40 ${scale === s ? 'bg-petal ring-cocoa' : 'bg-cream ring-cocoa/10'}`}>
                <div className="font-display text-[0.9rem] text-cocoa-deep">{s}×</div>
                <div className="text-[0.68rem] text-ink-soft">{Math.round(design.width * s)}×{Math.round(design.height * s)}</div>
              </button>
            ))}
          </div>
          <p className="mt-1 text-[0.75rem] text-ink-soft">1× is Instagram's exact size. Exports are never resized behind your back.</p>
        </Field>
        {fmt === 'jpg' && (
          <Field label={`JPG quality · ${quality}%`}>
            <input type="range" min={60} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full accent-[#ab706d]" aria-label="JPG quality" />
          </Field>
        )}
        {fmt === 'png' && (
          <label className="flex items-start gap-2.5 text-[0.88rem]">
            <input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} className="mt-1 accent-[#ab706d]" />
            <span>Transparent background<span className="block text-[0.75rem] text-ink-soft">Leaves out the page background — handy for stickers and overlays.</span></span>
          </label>
        )}
        <label className="flex items-start gap-2.5 text-[0.88rem]">
          <input type="checkbox" checked={watermark} disabled={!wmAsset} onChange={(e) => setWatermark(e.target.checked)} className="mt-1 accent-[#ab706d]" />
          <span>Add watermark<span className="block text-[0.75rem] text-ink-soft">{wmAsset ? `Uses “${wmAsset.name}” from your brand style, bottom-right.` : 'Choose a watermark in Brand Assets → Colors, Fonts & Logo.'}</span></span>
        </label>
        <Field label="File name">
          <div className="flex items-center gap-1">
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} aria-label="File name" />
            <span className="text-[0.85rem] text-ink-soft">{multi && pack === 'zip' ? '.zip' : `${multi && pack === 'files' ? '-01' : ''}.${fmt}`}</span>
          </div>
        </Field>
        {(emptySlots > 0 || soft.length > 0) && (
          <div className="space-y-1 rounded-2xl bg-butter-light p-3 text-[0.8rem] text-[#6b5520]">
            {emptySlots > 0 && <p className="flex gap-2"><AlertTriangle className="size-4 shrink-0" />{emptySlots} empty photo frame{emptySlots > 1 ? 's' : ''} will be left blank.</p>}
            {soft.length > 0 && <p className="flex gap-2"><AlertTriangle className="size-4 shrink-0" />Low-resolution photo{soft.length > 1 ? 's' : ''} at this size may look soft: {soft.join(', ')}.</p>}
          </div>
        )}
        <p className="text-[0.75rem] text-ink-soft">About {formatBytes(estimate)}{multi && pack !== 'current' ? ` per slide · ${design.pages.length} slides` : ''}.</p>
        {progress !== null && <ProgressBar value={progress} label="Rendering at full quality…" />}
      </div>
    </Modal>
  )
}
