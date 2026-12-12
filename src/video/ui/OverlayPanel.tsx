import { useLiveQuery } from 'dexie-react-hooks'
import { Copy, Trash2 } from 'lucide-react'
import { Button, MediaImage } from '../../components/ui'
import { db, uid } from '../../db/db'
import type { BrandStyle } from '../../db/types'
import { applyBrand, resolveColor } from '../../design/brand'
import { newDecor, newImage, paintOf } from '../../design/elements'
import { textHeight } from '../../design/render'
import { reflowText } from '../../design/store'
import { body, heading, pill, script } from '../../design/templates/kit'
import type { ColorRole, DesignElement, TextEl } from '../../design/types'
import { DECOR, DECOR_IDS, decorDataUrl, type DecorId } from '../../brand/decor'
import { frameWindow } from '../frames'
import { formatTime, totalDuration } from '../timeline'
import { OVERLAY_ANIMS, getVideoFormat, type OverlayAnim, type VOverlay, type VideoProject } from '../types'
import type { VideoEditor } from '../useVideoEditor'
import { Section, Select, Slider, secs } from './common'

type TextPreset = 'title' | 'script' | 'label' | 'caption'
const TEXT_PRESETS: { id: TextPreset; label: string; sample: string }[] = [
  { id: 'title', label: 'Title', sample: 'New clay friend!' },
  { id: 'script', label: 'Handwritten', sample: 'made with love' },
  { id: 'label', label: 'Label', sample: 'step 1 · shaping' },
  { id: 'caption', label: 'Caption', sample: 'Adding tiny details…' },
]

function makeText(kind: TextPreset, W: number): TextEl {
  const w = W * 0.8
  const x = (W - w) / 2
  switch (kind) {
    case 'title': return heading('New clay friend!', x, 0, w, { size: 84, align: 'center', stroke: { paint: paintOf('#fffaf6', 'surface'), width: 10 } })
    case 'script': return script('made with love', x, 0, w, { size: 90, align: 'center', stroke: { paint: paintOf('#fffaf6', 'surface'), width: 8 } })
    case 'label': return heading('step 1 · shaping', W * 0.25, 0, W * 0.5, { size: 44, align: 'center', paint: paintOf('#fffaf6', 'surface'), bg: pill('primary', 34, 14) })
    case 'caption': return body('Adding tiny details…', x, 0, w, { size: 40, weight: 700, align: 'center', paint: paintOf('#fffaf6', 'surface'), bg: { paint: { color: 'rgba(91,58,57,0.72)' }, padX: 28, padY: 14, radius: 24 } })
  }
}

/** Where a new overlay goes: inside the safe area, below earlier ones. */
function placeY(p: VideoProject, h: number) {
  const fmt = getVideoFormat(p.formatId)
  const n = p.overlays.length % 5
  // With a frame, start inside its video window so new text doesn't cover the frame's own words.
  const win = p.frame.page ? frameWindow(p.frame.page) : null
  if (win) return Math.min(win.y + win.h - h - 20, win.y + 80 + n * (win.h * 0.18))
  const top = fmt.safe ? fmt.safe.top + 40 : p.height * 0.08
  return Math.min(p.height - (fmt.safe?.bottom ?? 80) - h, top + n * (p.height * 0.12))
}

export function OverlayPanel({ ed, style, time }: { ed: VideoEditor; style?: BrandStyle; time: number }) {
  const p = ed.project!
  const total = totalDuration(p.clips)
  const assets = useLiveQuery(() => db.assets.filter((a) => ['mascot', 'logo', 'sticker', 'illustration', 'element', 'watermark'].includes(a.kind) && !a.builtInKey?.startsWith('decor-')).toArray(), []) ?? []
  const sel = ed.selection?.kind === 'overlay' ? p.overlays.find((o) => o.id === ed.selection!.id) : undefined

  const add = async (el: DesignElement) => {
    let e = el
    if (e.type === 'text') {
      const [page] = await reflowText(applyBrand([{ id: 'x', background: { kind: 'solid', paint: { color: '#fff' } }, elements: [e] }], style))
      e = page.elements[0]
    }
    e = { ...e, y: placeY(p, e.h), locked: false }
    const o: VOverlay = { id: uid(), el: e, start: Math.min(time, Math.max(0, total - 0.5)), end: null, anim: 'pop' }
    if (o.start < 0.3) o.start = 0
    ed.update((d) => ({ ...d, overlays: [...d.overlays, o] }))
    ed.setSelection({ kind: 'overlay', id: o.id })
  }
  const setO = (id: string, patch: Partial<VOverlay>, coalesce = true) => ed.update((d) => ({ ...d, overlays: d.overlays.map((o) => (o.id === id ? { ...o, ...patch } : o)) }), coalesce)
  const setEl = (o: VOverlay, patch: Partial<DesignElement>, coalesce = true) => setO(o.id, { el: { ...o.el, ...patch } as DesignElement }, coalesce)

  const base = Math.min(p.width, p.height)
  return (
    <div>
      {sel && <OverlayInspector o={sel} ed={ed} style={style} total={total} time={time} setO={setO} setEl={setEl} />}
      <Section title="Text">
        <div className="grid grid-cols-2 gap-2">
          {TEXT_PRESETS.map((t) => (
            <button key={t.id} type="button" onClick={() => add(makeText(t.id, p.width))}
              className="rounded-2xl bg-cream px-3 py-2.5 text-left ring-1 ring-cocoa/10 transition hover:bg-petal">
              <span className={`block truncate text-cocoa-deep ${t.id === 'script' ? 'font-hand text-xl' : t.id === 'title' ? 'font-display text-lg' : 'text-[0.85rem] font-semibold'}`}>{t.label}</span>
              <span className="block truncate text-[0.7rem] text-ink-soft">{t.sample}</span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Stickers & doodles">
        <div className="grid grid-cols-5 gap-1.5">
          {DECOR_IDS.map((id: DecorId) => (
            <button key={id} type="button" title={DECOR[id].name} aria-label={`Add ${DECOR[id].name}`}
              onClick={() => add({ ...newDecor(id, (p.width - base * 0.22) / 2, 0, base * 0.22, DECOR[id].fill), name: DECOR[id].name })}
              className="grid aspect-square place-items-center rounded-xl bg-cream p-1.5 ring-1 ring-cocoa/10 transition hover:bg-petal">
              <img src={decorDataUrl(id)} alt="" className="max-h-full max-w-full" />
            </button>
          ))}
        </div>
      </Section>
      <Section title="Yumori & logo">
        <div className="grid grid-cols-4 gap-1.5">
          {assets.map((a) => (
            <button key={a.id} type="button" title={a.name} aria-label={`Add ${a.name}`} onClick={async () => {
              const m = await db.media.get(a.mediaId)
              const ratio = m?.width && m.height ? m.width / m.height : 1
              const w = base * (a.kind === 'logo' || a.kind === 'watermark' ? 0.2 : 0.34)
              add(newImage(a.mediaId, (p.width - w) / 2, 0, w, w / ratio, { source: { kind: 'asset', refId: a.id }, fit: 'contain', name: a.name }))
            }} className="checker aspect-square overflow-hidden rounded-xl ring-1 ring-cocoa/10 transition hover:ring-2 hover:ring-cocoa">
              <MediaImage id={a.mediaId} fit="contain" className="size-full p-1" />
            </button>
          ))}
        </div>
        {!assets.length && <p className="text-[0.8rem] text-ink-soft">Upload artwork in Brand Assets to use it here.</p>}
      </Section>
      {p.overlays.length > 0 && (
        <Section title="On this video">
          <ul className="space-y-1">
            {p.overlays.map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => ed.setSelection({ kind: 'overlay', id: o.id })} aria-pressed={sel?.id === o.id}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[0.82rem] ring-1 ${sel?.id === o.id ? 'bg-petal ring-cocoa' : 'bg-cream ring-cocoa/10 hover:bg-petal/60'}`}>
                  <span className="truncate">{overlayName(o)}</span>
                  <span className="shrink-0 text-[0.7rem] text-ink-soft">{formatTime(o.start)}–{o.end === null ? 'end' : formatTime(o.end)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}

export const overlayName = (o: VOverlay) => (o.el.type === 'text' ? `“${o.el.text.split('\n')[0]}”` : o.el.name || 'Sticker')

const ROLES: ColorRole[] = ['surface', 'deep', 'primary', 'accent', 'accent2', 'highlight', 'sky', 'fresh', 'text']

function OverlayInspector({ o, ed, style, total, time, setO, setEl }: {
  o: VOverlay; ed: VideoEditor; style?: BrandStyle; total: number; time: number
  setO: (id: string, patch: Partial<VOverlay>, coalesce?: boolean) => void
  setEl: (o: VOverlay, patch: Partial<DesignElement>, coalesce?: boolean) => void
}) {
  const el = o.el
  const p = ed.project!
  const end = o.end ?? total
  // Size relative to the size it was added at, by scaling around the centre.
  const scaleBy = (f: number) => {
    const w = el.w * f
    const h = el.h * f
    const patch: Partial<DesignElement> = { w, h, x: el.x + (el.w - w) / 2, y: el.y + (el.h - h) / 2 }
    if (el.type === 'text') Object.assign(patch, { size: el.size * f, h: textHeight({ ...el, w, size: el.size * f }) })
    setEl(o, patch)
  }
  const color = el.type === 'text' || el.type === 'decor' ? el.paint.color : null
  return (
    <Section title={`Selected · ${overlayName(o)}`} action={
      <div className="flex">
        <Button size="sm" variant="ghost" icon={<Copy className="size-4" />} aria-label="Duplicate" onClick={() => {
          const c: VOverlay = { ...structuredClone(o), id: uid(), el: { ...structuredClone(o.el), id: uid(), x: o.el.x + 30, y: o.el.y + 30 } }
          ed.update((d) => ({ ...d, overlays: [...d.overlays, c] }))
          ed.setSelection({ kind: 'overlay', id: c.id })
        }} />
        <Button size="sm" variant="ghost" className="text-danger" icon={<Trash2 className="size-4" />} aria-label="Delete" onClick={() => { ed.update((d) => ({ ...d, overlays: d.overlays.filter((x) => x.id !== o.id) })); ed.setSelection(null) }} />
      </div>
    }>
      {el.type === 'text' && (
        <textarea className="field min-h-16" value={el.text} aria-label="Text" onChange={(e) => setEl(o, { text: e.target.value, h: textHeight({ ...el, text: e.target.value }) })} />
      )}
      {color !== null && (
        <div className="flex flex-wrap gap-1.5">
          {ROLES.map((r) => {
            const hex = resolveColor(style, r)
            return <button key={r} type="button" aria-label={`Colour ${r}`} aria-pressed={color === hex} onClick={() => setEl(o, { paint: paintOf(hex, r) } as Partial<DesignElement>, false)}
              className={`size-7 rounded-full ring-1 ring-cocoa/20 ${color === hex ? 'outline-2 outline-offset-2 outline-cocoa' : ''}`} style={{ background: hex }} />
          })}
        </div>
      )}
      <div className="flex items-center gap-2">
        <span className="text-[0.8rem] text-ink-soft">Size</span>
        <Button size="sm" variant="outline" onClick={() => scaleBy(0.85)} aria-label="Smaller">−</Button>
        <Button size="sm" variant="outline" onClick={() => scaleBy(1.15)} aria-label="Bigger">+</Button>
        <span className="ml-auto text-[0.72rem] text-ink-soft">Drag it on the video to move</span>
      </div>
      <Slider label="Rotation" value={el.rotation} min={-45} max={45} step={1} format={(v) => `${v}°`} onChange={(v) => setEl(o, { rotation: v })} />
      <Slider label="Opacity" value={el.opacity} min={0.1} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setEl(o, { opacity: v })} />
      <Select label="Animation" value={o.anim} options={OVERLAY_ANIMS} onChange={(v: OverlayAnim) => setO(o.id, { anim: v }, false)} />
      <div className="grid grid-cols-2 gap-2 text-[0.8rem]">
        <div className="rounded-xl bg-cream p-2 ring-1 ring-cocoa/10">
          <div className="text-ink-soft">Shows from</div>
          <div className="font-display text-cocoa-deep">{formatTime(o.start)}</div>
          <button type="button" className="mt-1 text-[0.72rem] text-cocoa underline" disabled={time >= end} onClick={() => setO(o.id, { start: Math.min(time, end - 0.3) }, false)}>Set to playhead</button>
        </div>
        <div className="rounded-xl bg-cream p-2 ring-1 ring-cocoa/10">
          <div className="text-ink-soft">Until</div>
          <div className="font-display text-cocoa-deep">{o.end === null ? 'the end' : formatTime(o.end)}</div>
          <div className="mt-1 flex gap-2 text-[0.72rem]">
            <button type="button" className="text-cocoa underline" disabled={time <= o.start} onClick={() => setO(o.id, { end: Math.max(time, o.start + 0.3) }, false)}>Playhead</button>
            {o.end !== null && <button type="button" className="text-cocoa underline" onClick={() => setO(o.id, { end: null }, false)}>End</button>}
          </div>
        </div>
      </div>
      <p className="text-[0.72rem] text-ink-soft">Visible for {secs(Math.max(0, end - o.start))}. Tip: move the playhead, then use “Set to playhead”.</p>
      {p.overlays.length > 1 && (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => ed.update((d) => ({ ...d, overlays: [...d.overlays.filter((x) => x.id !== o.id), o] }))}>Bring to front</Button>
          <Button size="sm" variant="ghost" onClick={() => ed.update((d) => ({ ...d, overlays: [o, ...d.overlays.filter((x) => x.id !== o.id)] }))}>Send to back</Button>
        </div>
      )}
    </Section>
  )
}
