import { Music2, Play, Plus, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useToast } from '../../components/feedback'
import { Button } from '../../components/ui'
import { uid } from '../../db/db'
import { SFX, getSfx } from '../sfx'
import { addAudioFile } from '../store'
import { formatTime, totalDuration } from '../timeline'
import type { VSound } from '../types'
import type { VideoEditor } from '../useVideoEditor'
import { Section, Slider, secs } from './common'

export function SoundPanel({ ed, time, preview, seek }: { ed: VideoEditor; time: number; preview: (id: string, v?: number) => void; seek: (t: number) => void }) {
  const p = ed.project!
  const total = totalDuration(p.clips)
  const sel = ed.selection?.kind === 'sound' ? p.sounds.find((s) => s.id === ed.selection!.id) : undefined
  const add = (effect: string) => {
    const s: VSound = { id: uid(), effect, at: Math.max(0, Math.min(time, Math.max(0, total - 0.2))), volume: 0.8 }
    ed.update((d) => ({ ...d, sounds: [...d.sounds, s].sort((a, b) => a.at - b.at) }))
    ed.setSelection({ kind: 'sound', id: s.id })
  }
  const set = (id: string, patch: Partial<VSound>, coalesce = true) =>
    ed.update((d) => ({ ...d, sounds: d.sounds.map((s) => (s.id === id ? { ...s, ...patch } : s)).sort((a, b) => a.at - b.at) }), coalesce)
  const groups = [...new Set(SFX.map((s) => s.group))]

  return (
    <div>
      {sel && (
        <Section title={`Selected · ${getSfx(sel.effect)?.name ?? sel.effect}`} action={
          <Button size="sm" variant="ghost" className="text-danger" icon={<Trash2 className="size-4" />} aria-label="Remove sound" onClick={() => { ed.update((d) => ({ ...d, sounds: d.sounds.filter((s) => s.id !== sel.id) })); ed.setSelection(null) }} />
        }>
          <Slider label="Plays at" value={sel.at} min={0} max={Math.max(0.1, total)} step={0.05} format={(v) => formatTime(v, 2)} onChange={(v) => set(sel.id, { at: v })} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => set(sel.id, { at: time }, false)}>Move to playhead ({formatTime(time)})</Button>
            <Button size="sm" variant="ghost" icon={<Play className="size-4" />} onClick={() => seek(Math.max(0, sel.at - 0.6))}>Hear it in place</Button>
          </div>
          <Slider label="Volume" value={sel.volume} min={0.05} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set(sel.id, { volume: v })} />
        </Section>
      )}
      <Section title="YUMORI sound effects">
        <p className="text-[0.75rem] text-ink-soft">Made by YUMORI STUDIO itself (synthesised, not recorded), so they're free to use in every video. Press ▶ to listen, + to add at the playhead ({formatTime(time)}).</p>
        {groups.map((g) => (
          <div key={g}>
            <h4 className="mb-1 mt-2 text-[0.72rem] font-semibold uppercase tracking-wide text-ink-soft">{g}</h4>
            <ul className="space-y-1">
              {SFX.filter((s) => s.group === g).map((s) => (
                <li key={s.id} className="flex items-center gap-1 rounded-xl bg-cream py-1 pl-3 pr-1 ring-1 ring-cocoa/10">
                  <span aria-hidden className="w-5 text-center">{s.emoji}</span>
                  <span className="min-w-0 flex-1 truncate text-[0.85rem] text-cocoa-deep">{s.name}</span>
                  <span className="text-[0.7rem] text-ink-soft">{secs(s.length)}</span>
                  <button type="button" aria-label={`Listen to ${s.name}`} onClick={() => preview(s.id)} className="grid size-8 place-items-center rounded-full text-cocoa hover:bg-petal"><Play className="size-4" /></button>
                  <button type="button" aria-label={`Add ${s.name} at the playhead`} disabled={!p.clips.length} onClick={() => add(s.id)} className="grid size-8 place-items-center rounded-full bg-cocoa text-white hover:bg-cocoa-deep disabled:opacity-40"><Plus className="size-4" /></button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Section>
      {p.sounds.length > 0 && (
        <Section title={`On this video · ${p.sounds.length}`}>
          <ul className="space-y-1">
            {p.sounds.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => { ed.setSelection({ kind: 'sound', id: s.id }); seek(s.at) }} aria-pressed={sel?.id === s.id}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-[0.82rem] ring-1 ${sel?.id === s.id ? 'bg-petal ring-cocoa' : 'bg-cream ring-cocoa/10 hover:bg-petal/60'}`}>
                  <span>{getSfx(s.effect)?.emoji} {getSfx(s.effect)?.name ?? s.effect}</span>
                  <span className="text-[0.72rem] text-ink-soft">{formatTime(s.at, 2)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}

export function MusicPanel({ ed }: { ed: VideoEditor }) {
  const p = ed.project!
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const m = p.music
  const set = (patch: Partial<NonNullable<typeof m>>, coalesce = true) => ed.update((d) => (d.music ? { ...d, music: { ...d.music, ...patch } } : d), coalesce)
  const upload = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    try {
      const { mediaId, duration } = await addAudioFile(f)
      ed.update((d) => ({ ...d, music: { mediaId, name: f.name, duration, volume: 0.5, offset: 0, fadeOut: true } }))
      toast('Music added')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not add that file', 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <Section title="Background music">
        <input ref={input} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
        <p className="rounded-2xl bg-butter-light px-3 py-2 text-[0.78rem] text-ink">
          Only use music you made yourself or have a licence for. For trending sounds, add them in the Instagram app when you post — that keeps your Reel eligible for them.
        </p>
        {m ? (
          <>
            <div className="flex items-center gap-2 rounded-2xl bg-cream px-3 py-2 ring-1 ring-cocoa/10">
              <Music2 className="size-5 text-cocoa" />
              <div className="min-w-0 flex-1"><div className="truncate text-[0.85rem] font-semibold text-cocoa-deep">{m.name}</div><div className="text-[0.72rem] text-ink-soft">{secs(m.duration)}</div></div>
            </div>
            <Slider label="Music volume" value={m.volume} min={0.05} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set({ volume: v })} />
            <Slider label="Start the song at" value={m.offset} min={0} max={Math.max(0, m.duration - 1)} step={0.5} format={secs} onChange={(v) => set({ offset: v })} />
            <label className="flex items-center gap-2 text-[0.85rem]"><input type="checkbox" checked={m.fadeOut} onChange={(e) => set({ fadeOut: e.target.checked }, false)} className="accent-[#ab706d]" />Fade out at the end</label>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" icon={<Upload className="size-4" />} loading={busy} onClick={() => input.current?.click()}>Replace</Button>
              <Button size="sm" variant="ghost" className="text-danger" icon={<Trash2 className="size-4" />} onClick={() => ed.update((d) => ({ ...d, music: null }))}>Remove music</Button>
            </div>
          </>
        ) : (
          <Button variant="outline" icon={<Upload className="size-4" />} loading={busy} onClick={() => input.current?.click()}>Add my music (MP3, M4A, WAV)</Button>
        )}
      </Section>
    </div>
  )
}
