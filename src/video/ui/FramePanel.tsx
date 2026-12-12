import { Check, Maximize } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { BrandStyle } from '../../db/types'
import { brandSwatches } from '../../design/brand'
import { renderThumb, textHeight } from '../../design/render'
import type { TextEl } from '../../design/types'
import { COLLECTIONS } from '../../design/templates/kit'
import { buildFrame, VIDEO_FRAMES, type VideoFrameDef } from '../frames'
import { getVideoFormat } from '../types'
import type { VideoEditor } from '../useVideoEditor'
import { Section } from './common'

const thumbs = new Map<string, Promise<string | null>>()
function frameThumb(f: VideoFrameDef, formatId: string, style?: BrandStyle) {
  const fmt = getVideoFormat(formatId)
  const key = `${f.id}|${fmt.designFormat}|${style?.id}:${style?.updatedAt}`
  let p = thumbs.get(key)
  if (!p) {
    p = buildFrame(f.id, fmt.designFormat, style).then(async (page) => (page ? URL.createObjectURL(await renderThumb(page, fmt.width, fmt.height, 260)) : null)).catch(() => null)
    thumbs.set(key, p)
  }
  return p
}

function FrameTile({ f, formatId, style, active, onPick }: { f: VideoFrameDef; formatId: string; style?: BrandStyle; active: boolean; onPick: () => void }) {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  useEffect(() => { let alive = true; frameThumb(f, formatId, style).then((u) => alive && setUrl(u)); return () => { alive = false } }, [f, formatId, style])
  const fmt = getVideoFormat(formatId)
  return (
    <button type="button" onClick={onPick} aria-pressed={active} title={f.blurb}
      className={`group relative overflow-hidden rounded-2xl bg-cream text-left ring-2 transition ${active ? 'ring-cocoa' : 'ring-transparent hover:ring-cocoa/30'}`}>
      <div style={{ aspectRatio: `${fmt.width}/${fmt.height}` }}>{url ? <img src={url} alt="" className="size-full object-cover" /> : <div className="skeleton size-full" />}</div>
      <div className="px-2 py-1.5">
        <div className="truncate font-display text-[0.8rem] text-cocoa-deep">{f.name}</div>
        <div className="truncate text-[0.66rem] text-ink-soft">{COLLECTIONS.find((c) => c.id === f.collection)?.name}</div>
      </div>
      {active && <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-cocoa text-white"><Check className="size-3.5" /></span>}
    </button>
  )
}

export function FramePanel({ ed, style }: { ed: VideoEditor; style?: BrandStyle }) {
  const p = ed.project!
  const fmt = getVideoFormat(p.formatId)
  const texts = (p.frame.page?.elements.filter((e) => e.type === 'text') ?? []) as TextEl[]
  const pick = async (id: string | null) => {
    const page = id ? await buildFrame(id, fmt.designFormat, style) : null
    ed.update((d) => ({ ...d, frame: { templateId: id, page } }))
  }
  const setText = (id: string, text: string) => ed.update((d) => d.frame.page ? ({
    ...d, frame: { ...d.frame, page: { ...d.frame.page, elements: d.frame.page.elements.map((e) => (e.id === id && e.type === 'text' ? { ...e, text, h: textHeight({ ...e, text }) } : e)) } },
  }) : d, true)
  const swatches = [...new Set(['#fdf2ea', '#fffaf6', '#1f1514', '#ffffff', ...brandSwatches(style).map((s) => s.hex)])]

  return (
    <div>
      <Section title="YUMORI frames">
        <p className="text-[0.78rem] text-ink-soft">Your clips play inside the frame. Frames follow your brand colours and keep text clear of Instagram's buttons.</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-2">
          <button type="button" onClick={() => pick(null)} aria-pressed={!p.frame.templateId}
            className={`flex flex-col items-center justify-center gap-1 rounded-2xl bg-cream p-3 text-[0.8rem] text-cocoa-deep ring-2 transition ${!p.frame.templateId ? 'ring-cocoa' : 'ring-transparent hover:ring-cocoa/30'}`}
            style={{ aspectRatio: `${fmt.width}/${fmt.height}` }}>
            <Maximize className="size-6" />No frame<span className="text-[0.68rem] text-ink-soft">full-screen video</span>
          </button>
          {VIDEO_FRAMES.map((f) => <FrameTile key={f.id} f={f} formatId={p.formatId} style={style} active={p.frame.templateId === f.id} onPick={() => pick(f.id)} />)}
        </div>
      </Section>
      {texts.length > 0 && (
        <Section title="Frame text">
          {texts.map((t) => (
            <label key={t.id} className="block">
              <span className="mb-1 block text-[0.75rem] text-ink-soft">{t.font.role === 'accent' ? 'Handwritten line' : t.font.role === 'heading' ? 'Title' : 'Small text'}</span>
              <input className="field" value={t.text} onChange={(e) => setText(t.id, e.target.value)} />
            </label>
          ))}
        </Section>
      )}
      <Section title="Background colour">
        <p className="text-[0.75rem] text-ink-soft">Shows behind “fit whole video” clips and during fades.</p>
        <div className="flex flex-wrap gap-2">
          {swatches.map((c) => (
            <button key={c} type="button" aria-label={`Background ${c}`} aria-pressed={p.background === c} onClick={() => ed.update((d) => ({ ...d, background: c }))}
              className={`size-8 rounded-full ring-1 ring-cocoa/20 ${p.background === c ? 'outline-2 outline-offset-2 outline-cocoa' : ''}`} style={{ background: c }} />
          ))}
          <input type="color" aria-label="Custom background colour" value={p.background.length === 7 ? p.background : '#fdf2ea'} onChange={(e) => ed.update((d) => ({ ...d, background: e.target.value }), true)} className="size-8 cursor-pointer rounded-full" />
        </div>
      </Section>
    </div>
  )
}
