import { Copy, Scaling } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, Modal } from '../../components/ui'
import { resizePage } from '../elements'
import { CUSTOM_FORMAT_ID, FORMATS, getFormat, MAX_SIZE, MIN_SIZE } from '../formats'
import type { Design } from '../types'

export interface ResizeTarget { formatId: string; width: number; height: number }

export function FormatPicker({ value, onChange }: { value: ResizeTarget; onChange: (t: ResizeTarget) => void }) {
  const custom = value.formatId === CUSTOM_FORMAT_ID
  const clamp = (n: number) => Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(n) || MIN_SIZE))
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {FORMATS.map((f) => {
          const r = f.width / f.height
          return (
            <button key={f.id} type="button" aria-pressed={value.formatId === f.id} onClick={() => onChange({ formatId: f.id, width: f.width, height: f.height })}
              className={`flex items-center gap-3 rounded-2xl p-3 text-left ring-1 transition ${value.formatId === f.id ? 'bg-petal ring-cocoa' : 'bg-cream ring-cocoa/10 hover:bg-petal/50'}`}>
              <span className="grid h-10 w-10 shrink-0 place-items-center">
                <span className="block rounded-[4px] border-2 border-cocoa bg-paper" style={{ width: r >= 1 ? 36 : 36 * r, height: r >= 1 ? 36 / r : 36 }} />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-[0.85rem] text-cocoa-deep">{f.label}</span>
                <span className="block text-[0.7rem] text-ink-soft">{f.width}×{f.height}</span>
              </span>
            </button>
          )
        })}
        <button type="button" aria-pressed={custom} onClick={() => onChange({ formatId: CUSTOM_FORMAT_ID, width: value.width, height: value.height })}
          className={`rounded-2xl p-3 text-left ring-1 transition ${custom ? 'bg-petal ring-cocoa' : 'bg-cream ring-cocoa/10 hover:bg-petal/50'}`}>
          <span className="block font-display text-[0.85rem] text-cocoa-deep">Custom size</span>
          <span className="block text-[0.7rem] text-ink-soft">Any width × height</span>
        </button>
      </div>
      {custom && (
        <div className="flex items-center gap-2">
          <label className="flex-1"><span className="label">Width (px)</span>
            <input type="number" className="field" min={MIN_SIZE} max={MAX_SIZE} value={value.width} onChange={(e) => onChange({ ...value, width: Number(e.target.value) })} onBlur={() => onChange({ ...value, width: clamp(value.width) })} /></label>
          <span className="mt-5 text-ink-soft">×</span>
          <label className="flex-1"><span className="label">Height (px)</span>
            <input type="number" className="field" min={MIN_SIZE} max={MAX_SIZE} value={value.height} onChange={(e) => onChange({ ...value, height: Number(e.target.value) })} onBlur={() => onChange({ ...value, height: clamp(value.height) })} /></label>
        </div>
      )}
      {custom && <p className="text-[0.75rem] text-ink-soft">Between {MIN_SIZE} and {MAX_SIZE} pixels on each side.</p>}
    </div>
  )
}

/** Smart resize: fits each element to the new canvas; the user can then fine-tune. */
export function resizeDesignPages(d: Pick<Design, 'pages' | 'width' | 'height'>, t: ResizeTarget) {
  return d.pages.map((p) => resizePage(p, d.width, d.height, t.width, t.height, getFormat(t.formatId)?.safe))
}

export function ResizeDialog({ open, onClose, design, onResize, onCopy }: {
  open: boolean; onClose: () => void; design: Design
  onResize: (t: ResizeTarget) => void; onCopy: (t: ResizeTarget) => void
}) {
  const [t, setT] = useState<ResizeTarget>({ formatId: design.formatId, width: design.width, height: design.height })
  useEffect(() => { if (open) setT(design.formatId === "feed-portrait" ? { formatId: "story", width: 1080, height: 1920 } : { formatId: "feed-portrait", width: 1080, height: 1350 }) }, [open, design.formatId])
  const valid = t.width >= MIN_SIZE && t.height >= MIN_SIZE && t.width <= MAX_SIZE && t.height <= MAX_SIZE
  const same = t.width === design.width && t.height === design.height
  return (
    <Modal open={open} onClose={onClose} title="Resize design" size="lg"
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="outline" icon={<Copy className="size-4" />} disabled={!valid || same} onClick={() => { onCopy(t); onClose() }}>Make a resized copy</Button>
        <Button icon={<Scaling className="size-4" />} disabled={!valid || same} onClick={() => { onResize(t); onClose() }}>Resize this design</Button>
      </>}>
      <p className="mb-4 text-[0.88rem] text-ink-soft">
        Now {design.width}×{design.height}. Elements are scaled and moved to fit the new shape — backgrounds stretch, things near an edge stay near that edge.
        Check the result and adjust anything that needs it. Resizing this design can be undone.
      </p>
      <FormatPicker value={t} onChange={setT} />
    </Modal>
  )
}
