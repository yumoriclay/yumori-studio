import { useLiveQuery } from 'dexie-react-hooks'
import { Image as ImageIcon, LayoutTemplate, Package, PaintBucket, Shapes, Type } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DECOR, DECOR_IDS, decorDataUrl, type DecorId } from '../../brand/decor'
import { useConfirm, useToast } from '../../components/feedback'
import { Chip, MediaImage, SearchInput } from '../../components/ui'
import { db } from '../../db/db'
import type { BrandStyle } from '../../db/types'
import { normalize } from '../../lib/format'
import { FALLBACK_FONTS, resolveColor, resolveFont } from '../brand'
import { newDecor, newImage, newShape, newText, paintOf, resizePage } from '../elements'
import { getFormat } from '../formats'
import { pagesFromTemplate, reflowText } from '../store'
import { useTemplateThumb } from '../templateThumbs'
import { COLLECTIONS, TEMPLATES, TEMPLATE_CATEGORIES, type TemplateDef } from '../templates'
import type { Background, ColorRole, MaskShape, ShapeKind, TextBinding, TextEl } from '../types'
import { addElement, MAX_SLIDES } from './actions'
import { ColorPicker, Row, Section, Segmented, Slider } from './controls'
import { PhotoSources, type PickedPhoto } from './PhotoSources'
import { ProductLink } from './ProductLink'
import type { Editor } from './useDesignEditor'

export type InsertTab = 'templates' | 'product' | 'photos' | 'text' | 'elements' | 'background'
export const INSERT_TABS: { id: InsertTab; label: string; icon: typeof Type }[] = [
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
  { id: 'product', label: 'Product', icon: Package },
  { id: 'photos', label: 'Photos', icon: ImageIcon },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'elements', label: 'Elements', icon: Shapes },
  { id: 'background', label: 'Background', icon: PaintBucket },
]

/** Adds a picked photo as a new image element, keeping its proportions. */
export function insertPhoto(ed: Editor, p: PickedPhoto) {
  const d = ed.design!
  const ratio = p.width && p.height ? p.width / p.height : 1
  const max = Math.min(d.width, d.height) * 0.6
  const w = ratio >= 1 ? max : max * ratio
  const h = ratio >= 1 ? max / ratio : max
  const asset = p.source.kind === 'asset'
  addElement(ed, newImage(p.mediaId, 0, 0, w, h, { source: p.source, fit: asset ? 'contain' : 'cover', name: asset ? 'Brand artwork' : 'Photo' }))
}

export function InsertPanel({ ed, tab, style }: { ed: Editor; tab: InsertTab; style?: BrandStyle }) {
  switch (tab) {
    case 'templates': return <TemplatesTab ed={ed} style={style} />
    case 'product': return <div className="p-4"><ProductLink ed={ed} /></div>
    case 'photos': return <div className="p-4"><PhotoSources compact onPick={(p) => insertPhoto(ed, p)} /></div>
    case 'text': return <TextTab ed={ed} style={style} />
    case 'elements': return <ElementsTab ed={ed} style={style} />
    case 'background': return <BackgroundTab ed={ed} />
  }
}

/* ───────────── Templates ───────────── */

function TemplateTile({ t, formatId, style, onPick }: { t: TemplateDef; formatId: string; style?: BrandStyle; onPick: () => void }) {
  const url = useTemplateThumb(t, formatId, style, 300)
  return (
    <button type="button" onClick={onPick} title={t.name} className="group overflow-hidden rounded-xl bg-cream text-left ring-1 ring-cocoa/10 transition hover:ring-2 hover:ring-cocoa">
      {url ? <img src={url} alt="" className="w-full" /> : <div className="skeleton aspect-[4/5]" />}
      <div className="truncate px-1.5 py-1 text-[0.7rem] text-cocoa-deep">{t.name}</div>
    </button>
  )
}

function TemplatesTab({ ed, style }: { ed: Editor; style?: BrandStyle }) {
  const d = ed.design!
  const confirm = useConfirm()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [col, setCol] = useState<string>('all')
  const nq = normalize(q.trim())
  // Templates made for this format first, then ones that will be resized.
  const list = useMemo(() => TEMPLATES.filter((t) => (col === 'all' || t.collection === col) &&
    (!nq || normalize(`${t.name} ${t.category} ${t.kind ?? ''} ${t.tags?.join(' ') ?? ''}`).includes(nq)))
    .sort((a, b) => Number(b.formats.includes(d.formatId)) - Number(a.formats.includes(d.formatId))), [nq, col, d.formatId])
  const thumbFormat = d.formatId === 'custom' ? 'feed-portrait' : d.formatId

  async function apply(t: TemplateDef) {
    const carousel = t.kind === 'carousel'
    const hasContent = carousel ? d.pages.some((p) => p.elements.length) : (ed.page?.elements.length ?? 0) > 0
    if (hasContent && !(await confirm(carousel
      ? { title: `Use the “${t.name}” carousel?`, message: `All ${d.pages.length} slide${d.pages.length > 1 ? 's' : ''} of this design are replaced with the template's slides. You can undo this (Ctrl+Z).`, confirmLabel: 'Replace slides' }
      : { title: `Use “${t.name}” on this ${d.pages.length > 1 ? 'slide' : 'page'}?`, message: 'It is replaced with the template. You can undo this (Ctrl+Z).', confirmLabel: 'Replace' }))) return
    const built = await pagesFromTemplate(t, d.formatId === 'custom' ? t.formats[0] : d.formatId, style)
    let pages = built.pages
    if (built.width !== d.width || built.height !== d.height) pages = pages.map((p) => resizePage(p, built.width, built.height, d.width, d.height, getFormat(d.formatId)?.safe))
    if (carousel) {
      ed.updateDoc((doc) => ({ ...doc, pages: pages.slice(0, MAX_SLIDES) }))
      ed.setPageIndex(0)
    } else {
      ed.updatePage((p) => ({ ...pages[0], id: p.id }))
    }
    if (!d.templateId) ed.setMeta({ templateId: t.id })
    ed.setSelection([])
    toast(`Template “${t.name}” applied`)
  }

  return (
    <div className="space-y-3 p-4">
      <SearchInput value={q} onChange={setQ} placeholder="Search templates…" />
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        <Chip active={col === 'all'} onClick={() => setCol('all')}>All</Chip>
        {COLLECTIONS.map((c) => <Chip key={c.id} active={col === c.id} onClick={() => setCol(c.id)}>{c.name}</Chip>)}
      </div>
      {TEMPLATE_CATEGORIES.map((cat) => {
        const items = list.filter((t) => t.category === cat)
        if (!items.length) return null
        return (
          <div key={cat}>
            <h4 className="eyebrow mb-1.5">{cat}</h4>
            <div className="grid grid-cols-2 gap-2">
              {items.map((t) => <TemplateTile key={t.id} t={t} formatId={thumbFormat} style={style} onPick={() => apply(t)} />)}
            </div>
          </div>
        )
      })}
      {!list.length && <p className="py-6 text-center text-[0.85rem] text-ink-soft">No templates match.</p>}
    </div>
  )
}

/* ───────────── Text ───────────── */

function TextTab({ ed, style }: { ed: Editor; style?: BrandStyle }) {
  const d = ed.design!
  const S = d.width / 1080
  const col = (r: ColorRole) => paintOf(resolveColor(style, r), r)
  const f = (r: 'heading' | 'body' | 'accent') => ({ family: resolveFont(style, r) || FALLBACK_FONTS[r], role: r })
  const add = async (el: TextEl) => {
    // Make sure the font is loaded so the box height is right.
    const [page] = await reflowText([{ id: '', background: { kind: 'solid', paint: col('background') }, elements: [el] }])
    addElement(ed, page.elements[0])
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('yumori:edit-text', { detail: el.id })), 60)
  }
  const presets: { label: string; preview: string; make: () => TextEl }[] = [
    { label: 'Heading', preview: 'font-display text-2xl font-semibold', make: () => newText({ text: 'Your heading', x: 0, y: 0, w: 860 * S, size: 96 * S, weight: 600, font: f('heading'), paint: col('deep') }) },
    { label: 'Subheading', preview: 'font-display text-lg', make: () => newText({ text: 'A little subheading', x: 0, y: 0, w: 760 * S, size: 54 * S, weight: 500, font: f('heading'), paint: col('primary') }) },
    { label: 'Body text', preview: 'text-sm', make: () => newText({ text: 'Handmade with love, one tiny piece at a time.', x: 0, y: 0, w: 720 * S, size: 36 * S, weight: 600, font: f('body'), paint: col('text'), lineHeight: 1.4 }) },
    { label: 'Handwritten', preview: 'font-hand text-2xl', make: () => newText({ text: 'made with love ♡', x: 0, y: 0, w: 640 * S, size: 72 * S, weight: 600, font: f('accent'), paint: col('primary') }) },
    { label: 'Label pill', preview: 'font-display text-sm rounded-full bg-blush px-3 py-0.5 inline-block', make: () => newText({ text: 'NEW ARRIVAL', x: 0, y: 0, w: 460 * S, size: 34 * S, weight: 700, letterSpacing: 4, font: f('heading'), paint: col('surface'), bg: { paint: col('primary'), padX: 30 * S, padY: 12 * S, radius: 999 } }) },
  ]
  const fields: { binding: TextBinding; label: string; size: number; role: 'heading' | 'body' }[] = [
    { binding: 'product.name', label: 'Product name', size: 80, role: 'heading' },
    { binding: 'product.price', label: 'Price', size: 56, role: 'heading' },
    { binding: 'product.shortDescription', label: 'Short description', size: 34, role: 'body' },
    { binding: 'product.material', label: 'Material', size: 30, role: 'body' },
    { binding: 'product.size', label: 'Size', size: 30, role: 'body' },
  ]
  const values = d.product?.values ?? {}
  return (
    <div>
      <Section title="Add text">
        <div className="space-y-2">
          {presets.map((p) => (
            <button key={p.label} type="button" onClick={() => add(p.make())} className="block w-full rounded-2xl bg-cream px-4 py-3 text-left text-cocoa-deep ring-1 ring-cocoa/10 transition hover:bg-petal">
              <span className={p.preview}>{p.label}</span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Product details">
        <p className="text-[0.75rem] text-ink-soft">Text that fills from the linked product. {d.product ? '' : 'Link a product in the Product tab first, or type your own.'}</p>
        <div className="flex flex-wrap gap-1.5">
          {fields.map((fl) => (
            <Chip key={fl.binding} onClick={() => add(newText({
              text: values[fl.binding] || fl.label, x: 0, y: 0, w: 800 * S, size: fl.size * S, weight: fl.role === 'heading' ? 600 : 600,
              font: f(fl.role), paint: col(fl.role === 'heading' ? 'deep' : 'text'), binding: fl.binding, label: fl.label, lineHeight: fl.role === 'body' ? 1.35 : 1.1,
            }))}>{fl.label}</Chip>
          ))}
        </div>
      </Section>
    </div>
  )
}

/* ───────────── Elements ───────────── */

const SHAPES: { kind: ShapeKind; label: string; ratio?: number }[] = [
  { kind: 'rect', label: 'Rectangle' }, { kind: 'ellipse', label: 'Circle' }, { kind: 'star', label: 'Star' }, { kind: 'heart', label: 'Heart' },
  { kind: 'scallop', label: 'Scallop' }, { kind: 'arch', label: 'Arch', ratio: 1.25 }, { kind: 'blob', label: 'Blob' }, { kind: 'sparkle', label: 'Sparkle' },
  { kind: 'cloud', label: 'Cloud', ratio: 0.62 }, { kind: 'ticket', label: 'Ticket', ratio: 0.5 }, { kind: 'line', label: 'Line', ratio: 0.02 },
]
const FRAMES: { mask: MaskShape; label: string; ratio: number }[] = [
  { mask: 'rect', label: 'Rounded', ratio: 1.25 }, { mask: 'circle', label: 'Circle', ratio: 1 }, { mask: 'arch', label: 'Arch', ratio: 1.3 },
  { mask: 'scallop', label: 'Scallop', ratio: 1 }, { mask: 'heart', label: 'Heart', ratio: 0.92 }, { mask: 'cloud', label: 'Cloud', ratio: 0.7 },
  { mask: 'blob', label: 'Blob', ratio: 1 }, { mask: 'ticket', label: 'Ticket', ratio: 0.62 },
]

function ElementsTab({ ed, style }: { ed: Editor; style?: BrandStyle }) {
  const d = ed.design!
  const base = Math.min(d.width, d.height)
  const [decorRole, setDecorRole] = useState<ColorRole | 'original'>('original')
  const [q, setQ] = useState('')
  const assets = useLiveQuery(() => db.assets.filter((a) => ['sticker', 'frame', 'illustration', 'element', 'mascot', 'logo', 'watermark', 'texture'].includes(a.kind)).toArray(), []) ?? []
  const nq = normalize(q.trim())
  const shownAssets = assets.filter((a) => !a.builtInKey?.startsWith('decor-') && (!nq || normalize(`${a.name} ${a.tags.join(' ')} ${a.kind}`).includes(nq)))
  const color = (id: DecorId) => (decorRole === 'original' ? { c: DECOR[id].fill } : { c: resolveColor(style, decorRole), r: decorRole })

  return (
    <div>
      <Section title="Stickers & doodles">
        <div className="flex flex-wrap gap-1">
          <button type="button" onClick={() => setDecorRole('original')} className={`rounded-full px-2.5 py-1 text-[0.72rem] ring-1 ${decorRole === 'original' ? 'bg-cocoa text-white ring-cocoa' : 'bg-cream ring-cocoa/15'}`}>Original</button>
          {(['primary', 'accent', 'accent2', 'highlight', 'sky', 'fresh'] as ColorRole[]).map((r) => (
            <button key={r} type="button" aria-label={`Recolor to ${r}`} title={`Brand ${r}`} onClick={() => setDecorRole(r)}
              className={`size-6 rounded-full ring-1 ring-cocoa/20 ${decorRole === r ? 'outline-2 outline-offset-2 outline-cocoa' : ''}`} style={{ background: resolveColor(style, r) }} />
          ))}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {DECOR_IDS.map((id) => {
            const { c, r } = color(id) as { c: string; r?: ColorRole }
            return (
              <button key={id} type="button" title={DECOR[id].name} aria-label={`Add ${DECOR[id].name}`} onClick={() => addElement(ed, newDecor(id, 0, 0, base * 0.22, c, r))}
                className="grid aspect-square place-items-center rounded-xl bg-cream p-2 ring-1 ring-cocoa/10 transition hover:bg-petal">
                <img src={decorDataUrl(id, c)} alt="" className="max-h-full max-w-full" />
              </button>
            )
          })}
        </div>
      </Section>
      <Section title="Photo frames">
        <p className="text-[0.72rem] text-ink-soft">An empty frame — click it, then “Add photo”, or drop a photo onto it.</p>
        <div className="grid grid-cols-4 gap-2">
          {FRAMES.map((fr) => (
            <button key={fr.mask} type="button" title={`${fr.label} frame`} onClick={() => {
              const w = base * 0.55
              addElement(ed, newImage(null, 0, 0, w, w * fr.ratio, { mask: fr.mask, radius: fr.mask === 'rect' ? w * 0.08 : fr.mask === 'ticket' ? w * 0.06 : 0, slot: { label: 'Photo', productPhoto: 'main' }, name: `${fr.label} photo frame` }))
            }} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl bg-cream text-[0.65rem] text-cocoa-deep ring-1 ring-cocoa/10 transition hover:bg-petal">
              <FramePreview mask={fr.mask} />
              {fr.label}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Shapes">
        <div className="grid grid-cols-4 gap-2">
          {SHAPES.map((s) => (
            <button key={s.kind} type="button" title={s.label} onClick={() => {
              const w = base * 0.4
              const fill = s.kind === 'line' ? null : paintOf(resolveColor(style, 'accent'), 'accent')
              addElement(ed, newShape(s.kind, 0, 0, w, Math.max(4, w * (s.ratio ?? 1)), {
                fill, radius: s.kind === 'rect' ? w * 0.12 : s.kind === 'ticket' ? w * 0.08 : 0,
                ...(s.kind === 'line' ? { stroke: { paint: paintOf(resolveColor(style, 'primary'), 'primary'), width: 6, dash: true } } : {}),
              }))
            }} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl bg-cream text-[0.65rem] text-cocoa-deep ring-1 ring-cocoa/10 transition hover:bg-petal">
              <FramePreview mask={s.kind as MaskShape} shape />
              {s.label}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Brand artwork">
        <SearchInput value={q} onChange={setQ} placeholder="Search your assets…" />
        <div className="grid grid-cols-3 gap-2">
          {shownAssets.map((a) => (
            <button key={a.id} type="button" title={a.name} onClick={async () => {
              const m = await db.media.get(a.mediaId)
              const ratio = m?.width && m.height ? m.width / m.height : 1
              const w = base * (a.kind === 'texture' ? 1 : a.kind === 'logo' || a.kind === 'watermark' ? 0.22 : 0.35)
              addElement(ed, newImage(a.mediaId, 0, 0, w, w / ratio, {
                source: { kind: 'asset', refId: a.id }, fit: 'contain', name: a.name,
                // Logos go in as locked brand elements so they don't get nudged by accident.
                ...(a.kind === 'logo' ? { brand: true, locked: true } : {}),
              }))
            }} className="checker aspect-square overflow-hidden rounded-xl ring-1 ring-cocoa/10 transition hover:ring-2 hover:ring-cocoa">
              <MediaImage id={a.mediaId} fit="contain" className="size-full p-1.5" />
            </button>
          ))}
        </div>
        {!shownAssets.length && <p className="text-[0.8rem] text-ink-soft">No matching assets. Upload more in Brand Assets.</p>}
      </Section>
    </div>
  )
}

function FramePreview({ mask, shape }: { mask: MaskShape | ShapeKind; shape?: boolean }) {
  const p: Record<string, string> = {
    rect: 'M4 4h24v28H4z', ellipse: 'M16 4a12 12 0 1 0 0.01 0z', circle: 'M16 4a12 12 0 1 0 0.01 0z', arch: 'M4 30V16a12 12 0 0 1 24 0v14z',
    scallop: 'M16 3l4 3 5-1 1 5 4 3-3 4 1 5-5 1-2 5-5-2-5 2-2-5-5-1 1-5-3-4 4-3 1-5 5 1z', heart: 'M16 29C6 22 3 16 5 11s9-6 11 0c2-6 9-5 11 0s-1 11-11 18z',
    cloud: 'M8 26a6 6 0 0 1 0-12 8 8 0 0 1 15-2 6 6 0 0 1 1 14z', blob: 'M17 4c7 0 12 6 11 13s-6 12-13 11S3 22 4 15 10 4 17 4z',
    ticket: 'M4 8h24v6a3 3 0 0 0 0 6v6H4v-6a3 3 0 0 0 0-6z', star: 'M16 3l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z',
    sparkle: 'M16 2c1 9 5 13 14 14-9 1-13 5-14 14-1-9-5-13-14-14 9-1 13-5 14-14z', line: 'M3 16h26',
  }
  return (
    <svg viewBox="0 0 32 34" className="h-7 w-7" aria-hidden>
      <path d={p[mask] ?? p.rect} fill={mask === 'line' ? 'none' : shape ? '#f8bbb9' : '#fde3e0'} stroke="#ab706d" strokeWidth="1.6" strokeDasharray={mask === 'line' ? '3 2' : undefined} strokeLinejoin="round" />
    </svg>
  )
}

/* ───────────── Background ───────────── */

function BackgroundTab({ ed }: { ed: Editor }) {
  const bg = ed.page!.background
  const [picking, setPicking] = useState(false)
  const set = (b: Background) => ed.updatePage((p) => ({ ...p, background: b }))
  const base = bg.kind === 'solid' ? bg.paint : bg.kind === 'gradient' ? bg.from : bg.kind === 'pattern' ? bg.paint : { color: '#fdf2ea', role: 'background' as const }
  const toast = useToast()
  return (
    <div>
      <Section title="Background type">
        <Segmented label="Background type" value={bg.kind} onChange={(k) => {
          if (k === 'solid') set({ kind: 'solid', paint: base })
          if (k === 'gradient') set({ kind: 'gradient', from: base, to: { color: '#d9d0f0', role: 'accent2' }, angle: 0 })
          if (k === 'pattern') set({ kind: 'pattern', paint: base, dot: { color: '#f8bbb9', role: 'accent' }, pattern: 'dots', size: 54 })
          if (k === 'image') setPicking(true)
        }} options={[{ value: 'solid', label: 'Color' }, { value: 'gradient', label: 'Gradient' }, { value: 'pattern', label: 'Pattern' }, { value: 'image', label: 'Photo' }]} />
      </Section>
      {bg.kind === 'solid' && <Section title="Color"><ColorPicker value={bg.paint} onChange={(paint) => set({ ...bg, paint })} /></Section>}
      {bg.kind === 'gradient' && (
        <Section title="Gradient">
          <Row label="From (top)"><ColorPicker label="Gradient start" value={bg.from} onChange={(from) => set({ ...bg, from })} /></Row>
          <Row label="To (bottom)"><ColorPicker label="Gradient end" value={bg.to} onChange={(to) => set({ ...bg, to })} /></Row>
          <Row label="Angle"><Slider label="Gradient angle" min={0} max={360} value={bg.angle} suffix="°" onChange={(angle) => { ed.beginGesture(); set({ ...bg, angle }) }} onCommit={ed.endGesture} /></Row>
        </Section>
      )}
      {bg.kind === 'pattern' && (
        <Section title="Pattern">
          <Segmented label="Pattern" value={bg.pattern} onChange={(pattern) => set({ ...bg, pattern })} options={[{ value: 'dots', label: 'Dots' }, { value: 'grid', label: 'Grid' }, { value: 'stripes', label: 'Stripes' }, { value: 'gingham', label: 'Gingham' }]} />
          <Row label="Paper"><ColorPicker label="Pattern background" value={bg.paint} onChange={(paint) => set({ ...bg, paint })} /></Row>
          <Row label="Pattern color"><ColorPicker label="Pattern color" value={bg.dot} onChange={(dot) => set({ ...bg, dot })} /></Row>
          <Row label="Size"><Slider label="Pattern size" min={12} max={200} value={bg.size} onChange={(size) => { ed.beginGesture(); set({ ...bg, size }) }} onCommit={ed.endGesture} /></Row>
        </Section>
      )}
      {bg.kind === 'image' && (
        <Section title="Photo background">
          <button type="button" onClick={() => setPicking(true)} className="block w-full overflow-hidden rounded-xl ring-1 ring-cocoa/15"><MediaImage id={bg.mediaId} className="aspect-video w-full" /></button>
          <Row label="Tint"><ColorPicker label="Tint" value={bg.tint ?? null} allowNone onNone={() => set({ ...bg, tint: undefined })} onChange={(tint) => set({ ...bg, tint, tintOpacity: bg.tintOpacity ?? 0.3 })} /></Row>
          {bg.tint && <Row label="Tint strength"><Slider label="Tint strength" min={0} max={100} value={Math.round((bg.tintOpacity ?? 0.3) * 100)} suffix="%" onChange={(v) => { ed.beginGesture(); set({ ...bg, tintOpacity: v / 100 }) }} onCommit={ed.endGesture} /></Row>}
        </Section>
      )}
      {picking && (
        <Section title="Choose a background photo">
          <PhotoSources compact onPick={(p) => { set({ kind: 'image', mediaId: p.mediaId, tint: bg.kind === 'image' ? bg.tint : undefined, tintOpacity: bg.kind === 'image' ? bg.tintOpacity : undefined }); setPicking(false); toast('Background photo set') }} />
          <button type="button" className="text-[0.8rem] text-cocoa hover:underline" onClick={() => setPicking(false)}>Cancel</button>
        </Section>
      )}
    </div>
  )
}
