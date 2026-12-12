import { ChevronLeft, ChevronRight, Copy, Film, Scissors, Trash2, Upload } from 'lucide-react'
import { useRef } from 'react'
import { useConfirm } from '../../components/feedback'
import { Button, MediaImage } from '../../components/ui'
import { uid } from '../../db/db'
import { clampTrim, clipLength, formatTime, locate, segments, splitClip } from '../timeline'
import { CLIP_ANIMS, SPEEDS, type ClipAnim, type VClip } from '../types'
import type { VideoEditor } from '../useVideoEditor'
import { Section, Segmented, Select, Slider, secs } from './common'

export function AddClipsButton({ onFiles, busy, label = 'Add video clips', variant = 'primary' }: { onFiles: (f: File[]) => void; busy?: boolean; label?: string; variant?: 'primary' | 'outline' }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={input} type="file" accept="video/*,.mov,.mp4,.m4v,.webm" multiple hidden onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
      <Button variant={variant} icon={<Upload className="size-4" />} loading={busy} onClick={() => input.current?.click()}>{label}</Button>
    </>
  )
}

export function ClipPanel({ ed, time, seek, onFiles, busy }: { ed: VideoEditor; time: number; seek: (t: number) => void; onFiles: (f: File[]) => void; busy: boolean }) {
  const p = ed.project!
  const confirm = useConfirm()
  const segs = segments(p.clips)
  const sel = ed.selection?.kind === 'clip' ? segs.find((s) => s.clip.id === ed.selection!.id) : undefined
  const at = locate(segs, time)

  const setClip = (id: string, patch: Partial<VClip>, coalesce = true) =>
    ed.update((d) => ({ ...d, clips: d.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)) }), coalesce)

  const split = () => {
    const next = splitClip(p.clips, time)
    if (next) ed.update((d) => ({ ...d, clips: next }))
  }
  const move = (i: number, to: number) => ed.update((d) => {
    const clips = [...d.clips]
    const [c] = clips.splice(i, 1)
    clips.splice(to, 0, c)
    return { ...d, clips }
  })

  return (
    <div>
      <Section title="Clips">
        <AddClipsButton onFiles={onFiles} busy={busy} variant="outline" />
        <p className="text-[0.75rem] text-ink-soft">Your original files are kept untouched — trimming and speed only change how they play.</p>
        <Button variant="ghost" size="sm" icon={<Scissors className="size-4" />} disabled={!at || !splitClip(p.clips, time)} onClick={split}>
          Split at {formatTime(time)} <kbd className="ml-1 rounded bg-cream px-1 text-[0.7rem]">S</kbd>
        </Button>
        {!p.clips.length && <p className="text-[0.85rem] text-ink-soft">No clips yet. Add the videos you filmed — they play one after another.</p>}
        <ol className="space-y-1.5">
          {segs.map((s) => (
            <li key={s.clip.id}>
              <button type="button" onClick={() => { ed.setSelection({ kind: 'clip', id: s.clip.id }); seek(s.start + 0.01) }} aria-pressed={sel?.clip.id === s.clip.id}
                className={`flex w-full items-center gap-2.5 rounded-2xl p-1.5 text-left ring-1 transition ${sel?.clip.id === s.clip.id ? 'bg-petal ring-cocoa' : 'bg-cream ring-cocoa/10 hover:bg-petal/60'}`}>
                <MediaImage id={s.clip.mediaId} className="h-12 w-9 shrink-0 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.85rem] font-semibold text-cocoa-deep">{s.index + 1}. {s.clip.name}</span>
                  <span className="text-[0.72rem] text-ink-soft">{secs(s.length)}{s.clip.speed !== 1 ? ` · ${s.clip.speed}×` : ''}{s.clip.enter !== 'none' || s.clip.exit !== 'none' ? ' · ✨' : ''}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </Section>

      {sel && (
        <>
          <Section title={`Clip ${sel.index + 1} · ${sel.clip.name}`}>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="ghost" icon={<ChevronLeft className="size-4" />} disabled={sel.index === 0} onClick={() => move(sel.index, sel.index - 1)}>Earlier</Button>
              <Button size="sm" variant="ghost" icon={<ChevronRight className="size-4" />} disabled={sel.index === p.clips.length - 1} onClick={() => move(sel.index, sel.index + 1)}>Later</Button>
              <Button size="sm" variant="ghost" icon={<Copy className="size-4" />} onClick={() => ed.update((d) => ({ ...d, clips: [...d.clips.slice(0, sel.index + 1), { ...sel.clip, id: uid() }, ...d.clips.slice(sel.index + 1)] }))}>Duplicate</Button>
              <Button size="sm" variant="ghost" className="text-danger" icon={<Trash2 className="size-4" />} onClick={async () => {
                if (await confirm({ title: 'Remove this clip?', message: 'It is removed from this video. The original file stays until nothing uses it. You can undo this.', confirmLabel: 'Remove clip', danger: true })) {
                  ed.update((d) => ({ ...d, clips: d.clips.filter((c) => c.id !== sel.clip.id) }))
                  ed.setSelection(null)
                }
              }}>Remove</Button>
            </div>
          </Section>

          <Section title="Trim">
            <Slider label="Start" value={sel.clip.in} min={0} max={sel.clip.duration} step={0.05} format={secs}
              onChange={(v) => { setClip(sel.clip.id, clampTrim(sel.clip, v, sel.clip.out)); seek(sel.start) }} />
            <Slider label="End" value={sel.clip.out} min={0} max={sel.clip.duration} step={0.05} format={secs}
              onChange={(v) => { const t = clampTrim(sel.clip, sel.clip.in, v); setClip(sel.clip.id, t); seek(sel.start + clipLength({ ...sel.clip, ...t }) - 0.05) }} />
            <div className="flex flex-wrap items-center gap-2 text-[0.78rem] text-ink-soft">
              <span>Uses {secs(sel.clip.out - sel.clip.in)} of {secs(sel.clip.duration)}</span>
              {at?.seg.clip.id === sel.clip.id && (
                <>
                  <button type="button" className="rounded-full bg-cream px-2.5 py-1 ring-1 ring-cocoa/15 hover:bg-petal" onClick={() => setClip(sel.clip.id, clampTrim(sel.clip, at.source, sel.clip.out), false)}>Start here</button>
                  <button type="button" className="rounded-full bg-cream px-2.5 py-1 ring-1 ring-cocoa/15 hover:bg-petal" onClick={() => setClip(sel.clip.id, clampTrim(sel.clip, sel.clip.in, at.source), false)}>End here</button>
                </>
              )}
            </div>
          </Section>

          <Section title="Speed">
            <Segmented label="Playback speed" value={sel.clip.speed} options={SPEEDS.map((s) => ({ id: s, label: s === 1 ? 'Normal' : `${s}×` }))}
              onChange={(v) => setClip(sel.clip.id, { speed: v }, false)} />
            <p className="text-[0.75rem] text-ink-soft">Slow (0.5×) is lovely for details; 2–4× turns a long process into a quick timelapse. Clip length: {secs(sel.length)}.</p>
          </Section>

          <Section title="Animation">
            <div className="grid grid-cols-2 gap-2">
              <Select label="Appear" value={sel.clip.enter} options={CLIP_ANIMS} onChange={(v: ClipAnim) => setClip(sel.clip.id, { enter: v }, false)} />
              <Select label="Disappear" value={sel.clip.exit} options={CLIP_ANIMS} onChange={(v: ClipAnim) => setClip(sel.clip.id, { exit: v }, false)} />
            </div>
            <Slider label="Animation length" value={sel.clip.animDuration} min={0.2} max={2} step={0.1} format={secs} onChange={(v) => setClip(sel.clip.id, { animDuration: v })} />
            <Button size="sm" variant="ghost" onClick={() => ed.update((d) => ({ ...d, clips: d.clips.map((c) => ({ ...c, enter: sel.clip.enter, exit: sel.clip.exit, animDuration: sel.clip.animDuration })) }))}>
              Use these animations on every clip
            </Button>
          </Section>

          <Section title="Picture & sound">
            <Segmented label="Fit in frame" value={sel.clip.fit} options={[{ id: 'cover', label: 'Fill (crop edges)' }, { id: 'contain', label: 'Fit whole video' }]}
              onChange={(v) => setClip(sel.clip.id, { fit: v }, false)} />
            {sel.clip.hasAudio
              ? <Slider label="Clip volume" value={sel.clip.volume} min={0} max={1} step={0.05} format={(v) => (v === 0 ? 'Muted' : `${Math.round(v * 100)}%`)} onChange={(v) => setClip(sel.clip.id, { volume: v })} />
              : <p className="flex items-center gap-1.5 text-[0.78rem] text-ink-soft"><Film className="size-3.5" />This clip has no sound.</p>}
          </Section>
        </>
      )}
    </div>
  )
}
