import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft, Check, CloudOff, Copy, Download, Film, Frame, ImagePlus, Loader2, Music2, Pause, Play, Redo2, SkipBack, Smile, SquareDashed, Undo2, Volume2,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Menu } from '../components/Menu'
import { useToast } from '../components/feedback'
import { Button, EmptyState, IconButton } from '../components/ui'
import { db, uid } from '../db/db'
import type { ID } from '../db/types'
import { addImage, releaseMedia } from '../lib/media'
import { elementBounds } from '../design/elements'
import { canvasToBlob } from '../design/render'
import { startDesign } from '../design/start'
import { activeBrandStyle } from '../design/store'
import type { ImageEl } from '../design/types'
import { prepareLayers, releaseLayers, type Prepared } from '../video/compose'
import { VideoPlayer } from '../video/player'
import { addVideoFile, duplicateVideoProject, isVideoFile, projectMediaIds } from '../video/store'
import { formatTime, overlayFx, splitClip, totalDuration } from '../video/timeline'
import { getVideoFormat, type VClip } from '../video/types'
import { useVideoEditor, type VideoEditor as Ed } from '../video/useVideoEditor'
import { MusicPanel, SoundPanel } from '../video/ui/AudioPanels'
import { AddClipsButton, ClipPanel } from '../video/ui/ClipPanel'
import { ExportVideoDialog } from '../video/ui/ExportVideoDialog'
import { FramePanel } from '../video/ui/FramePanel'
import { OverlayPanel } from '../video/ui/OverlayPanel'
import { Timeline } from '../video/ui/Timeline'
import { useWide } from '../video/ui/common'

type Tab = 'clips' | 'frame' | 'overlays' | 'sounds' | 'music'
const TABS: { id: Tab; label: string; icon: typeof Film }[] = [
  { id: 'clips', label: 'Clips', icon: Film },
  { id: 'frame', label: 'Frame', icon: Frame },
  { id: 'overlays', label: 'Stickers', icon: Smile },
  { id: 'sounds', label: 'Sounds', icon: Volume2 },
  { id: 'music', label: 'Music', icon: Music2 },
]
/** Preview renders at half size: smooth on phones, sharp enough to judge. */
const PREVIEW_SCALE = 0.5

function SaveIndicator({ ed }: { ed: Ed }) {
  const s = ed.saveState
  return (
    <span role="status" aria-live="polite" className={`inline-flex items-center gap-1 text-[0.7rem] ${s === 'error' ? 'text-danger' : 'text-ink-soft'}`}>
      {s === 'saving' && <><Loader2 className="size-3 animate-spin" />Saving…</>}
      {s === 'unsaved' && <><span className="size-1.5 rounded-full bg-gold" />Unsaved</>}
      {s === 'saved' && <><Check className="size-3 text-[#5f8f52]" />Saved</>}
      {s === 'error' && <><CloudOff className="size-3" />Couldn't save</>}
    </span>
  )
}

export default function VideoEditorPage() {
  const { id } = useParams<{ id: ID }>()
  const ed = useVideoEditor(id!)
  const p = ed.project
  if (p === undefined) return <div className="grid h-dvh place-items-center text-cocoa"><Loader2 className="size-8 animate-spin" /></div>
  if (p === null) {
    return (
      <div className="grid h-dvh place-items-center p-6">
        <EmptyState title="This video doesn't exist any more" decor="cloud" action={<Button onClick={() => history.back()}>Go back</Button>}>It may have been deleted.</EmptyState>
      </div>
    )
  }
  return <Editor ed={ed} />
}

function Editor({ ed }: { ed: Ed }) {
  const p = ed.project!
  const nav = useNavigate()
  const toast = useToast()
  const style = useLiveQuery(async () => (await activeBrandStyle()) ?? null, [])
  const fmt = getVideoFormat(p.formatId)
  const total = totalDuration(p.clips)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<VideoPlayer | null>(null)
  const layersRef = useRef<Prepared | null>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [tab, setTab] = useState<Tab>('clips')
  const [busy, setBusy] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [showSafe, setShowSafe] = useState(false)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const seenMedia = useRef(new Set<ID>())
  const wide = useWide()

  /* ───── Player ───── */
  useEffect(() => {
    const player = new VideoPlayer(canvasRef.current!)
    playerRef.current = player
    let last = 0
    player.onTime = (t) => {
      const now = performance.now()
      if (!player.playing || now - last > 60) { last = now; setTime(t) }
    }
    player.onPlayState = setPlaying
    return () => {
      player.destroy()
      playerRef.current = null
      releaseLayers(layersRef.current)
      layersRef.current = null
    }
  }, [])

  // Re-prepare layers (cached) and hand the project to the player on every change.
  useEffect(() => {
    let alive = true
    for (const mid of projectMediaIds(p)) seenMedia.current.add(mid)
    prepareLayers(p, PREVIEW_SCALE, 'preview', layersRef.current ?? undefined).then((layers) => {
      if (!alive) { releaseLayers(layers, layersRef.current ?? undefined); return }
      const old = layersRef.current
      layersRef.current = layers
      releaseLayers(old, layers)
      playerRef.current?.setProject(p, layers)
    })
    return () => { alive = false }
  }, [p])

  // On leaving: save, refresh the thumbnail, and free files this session stopped using.
  useEffect(() => () => {
    const ids = [...seenMedia.current]
    setTimeout(() => { void releaseMedia(ids) }, 1500)
  }, [])

  const seek = useCallback((t: number) => playerRef.current?.seek(t), [])
  const toggle = useCallback(() => {
    const pl = playerRef.current
    if (!pl) return
    if (pl.playing) pl.pause(); else pl.play()
  }, [])

  // Thumbnail: a small still of the current preview, refreshed after saves.
  const thumbAt = useRef(0)
  useEffect(() => {
    if (ed.saveState !== 'saved' || !p.clips.length || Date.now() - thumbAt.current < 8000) return
    thumbAt.current = Date.now()
    const c = canvasRef.current
    if (!c) return
    const t = document.createElement('canvas')
    const s = 360 / Math.max(c.width, c.height)
    t.width = Math.round(c.width * s)
    t.height = Math.round(c.height * s)
    t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height)
    t.toBlob((b) => { if (b) void ed.setMeta({ thumb: b }) }, 'image/webp', 0.8)
  }, [ed.saveState])

  /* ───── Stage size: fit the canvas into the available space ───── */
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      const s = Math.min((r.width - 24) / p.width, (r.height - 24) / p.height)
      setBox({ w: Math.max(40, p.width * s), h: Math.max(40, p.height * s) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [p.width, p.height])

  /* ───── Adding clips ───── */
  const addClips = useCallback(async (files: File[]) => {
    const vids = files.filter(isVideoFile)
    if (!vids.length) { if (files.length) toast('Those files are not videos (MP4, MOV, WebM).', 'error'); return }
    setBusy(true)
    let added = 0
    for (const f of vids) {
      try {
        const { clip } = await addVideoFile(f)
        const c: VClip = { ...clip, id: uid() }
        ed.update((d) => ({ ...d, clips: [...d.clips, c], name: d.clips.length || d.name !== 'Untitled video' ? d.name : c.name }))
        added++
      } catch (e) {
        toast(e instanceof Error ? e.message : `Could not add ${f.name}`, 'error')
      }
    }
    setBusy(false)
    if (added) toast(added === 1 ? 'Clip added' : `${added} clips added`)
  }, [ed, toast])

  /* ───── Dragging overlays on the preview ───── */
  const drag = useRef<{ id: string; x0: number; y0: number; ex: number; ey: number } | null>(null)
  const toProject = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * p.width, y: ((e.clientY - r.top) / r.height) * p.height }
  }
  const onStageDown = (e: RPointerEvent) => {
    const pt = toProject(e)
    const hit = [...p.overlays].reverse().find((o) => {
      if (!overlayFx(o, time, total).visible && !(ed.selection?.kind === 'overlay' && ed.selection.id === o.id)) return false
      const b = elementBounds(o.el)
      return pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h
    })
    if (!hit) { if (ed.selection?.kind === 'overlay') ed.setSelection(null); return }
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    ed.setSelection({ kind: 'overlay', id: hit.id })
    setTab('overlays')
    drag.current = { id: hit.id, x0: pt.x, y0: pt.y, ex: hit.el.x, ey: hit.el.y }
  }
  const onStageMove = (e: RPointerEvent) => {
    const d = drag.current
    if (!d) return
    const pt = toProject(e)
    const x = d.ex + pt.x - d.x0
    const y = d.ey + pt.y - d.y0
    ed.update((doc) => ({ ...doc, overlays: doc.overlays.map((o) => (o.id === d.id ? { ...o, el: { ...o.el, x, y } } : o)) }), true)
  }
  const onStageUp = () => { drag.current = null }
  const selOverlay = ed.selection?.kind === 'overlay' ? p.overlays.find((o) => o.id === ed.selection!.id) : undefined

  /* ───── Keyboard ───── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('[role="dialog"]')) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (e.key === ' ' && !t.closest('button')) { e.preventDefault(); toggle() }
      else if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) ed.redo(); else ed.undo() }
      else if (mod && k === 'y') { e.preventDefault(); ed.redo() }
      else if (mod && k === 's') { e.preventDefault(); void ed.save().then(() => toast('Saved')) }
      else if (!mod && k === 's') {
        const next = splitClip(p.clips, time)
        if (next) ed.update((d) => ({ ...d, clips: next })); else toast('Move the playhead inside a clip to split it', 'info')
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        seek(time + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30))
      } else if (e.key === 'Home') seek(0)
      else if ((e.key === 'Delete' || e.key === 'Backspace') && ed.selection) {
        e.preventDefault()
        const s = ed.selection
        ed.update((d) => ({
          ...d,
          clips: s.kind === 'clip' ? d.clips.filter((c) => c.id !== s.id) : d.clips,
          overlays: s.kind === 'overlay' ? d.overlays.filter((o) => o.id !== s.id) : d.overlays,
          sounds: s.kind === 'sound' ? d.sounds.filter((x) => x.id !== s.id) : d.sounds,
        }))
        ed.setSelection(null)
      } else if (e.key === 'Escape') ed.setSelection(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ed, p.clips, time, seek, toggle, toast])

  /* ───── Actions ───── */
  const makeCover = async () => {
    const still = playerRef.current?.rawSnapshot() ?? playerRef.current?.snapshot()
    if (!still) return
    try {
      const blob = await canvasToBlob(still, 'image/jpeg', 0.92)
      still.width = still.height = 0
      const mediaId = await addImage(blob, { name: `${p.name} · frame ${formatTime(time)}.jpg` })
      const designId = await startDesign({ templateId: 'reel-sweet-process', formatId: 'reel-cover', name: `${p.name} · Reel cover` })
      const d = await db.designs.get(designId)
      if (d) {
        let done = false
        const pages = d.pages.map((pg) => ({ ...pg, elements: pg.elements.map((el) => {
          if (done || el.type !== 'image' || !el.slot) return el
          done = true
          return { ...el, mediaId, fit: 'cover', source: { kind: 'upload' } } as ImageEl
        }) }))
        await db.designs.update(designId, { pages })
      }
      await ed.save()
      nav(`/studio/d/${designId}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not make the cover', 'error')
    }
  }

  const panel = useMemo(() => {
    switch (tab) {
      case 'clips': return <ClipPanel ed={ed} time={time} seek={seek} onFiles={addClips} busy={busy} />
      case 'frame': return <FramePanel ed={ed} style={style ?? undefined} />
      case 'overlays': return <OverlayPanel ed={ed} style={style ?? undefined} time={time} />
      case 'sounds': return <SoundPanel ed={ed} time={time} seek={seek} preview={(id, v) => playerRef.current?.preview(id, v)} />
      case 'music': return <MusicPanel ed={ed} />
    }
  }, [tab, ed, time, seek, addClips, busy, style])

  const tabs = (
    <nav aria-label="Video tools" className="flex shrink-0 gap-1 overflow-x-auto border-b border-cocoa/10 bg-paper px-2 py-1.5">
      {TABS.map((t) => (
        <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}
          className={`flex min-w-[3.6rem] flex-1 flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 font-display text-[0.68rem] transition ${tab === t.id ? 'bg-petal text-cocoa-deep' : 'text-ink-soft hover:bg-cream'}`}>
          <t.icon className="size-5" />{t.label}
        </button>
      ))}
    </nav>
  )

  const safe = fmt.safe
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-cream"
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void addClips([...e.dataTransfer.files]) } }}>
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-cocoa/10 bg-paper px-2 sm:gap-2 sm:px-3">
        <IconButton label="Back to videos" onClick={() => { void ed.save(); nav('/studio?tab=videos') }}><ArrowLeft className="size-5" /></IconButton>
        <div className="min-w-0 flex-1">
          <input value={p.name} aria-label="Video name" onChange={(e) => ed.update((d) => ({ ...d, name: e.target.value }), true)}
            className="w-full max-w-72 truncate rounded-lg bg-transparent px-1.5 py-0.5 font-display text-[0.98rem] text-cocoa-deep hover:bg-cream focus:bg-white focus:outline-none" />
          <div className="flex items-center gap-2 px-1.5 text-[0.7rem] text-ink-soft"><span className="truncate">{fmt.label} · {formatTime(total)}</span><SaveIndicator ed={ed} /></div>
        </div>
        <IconButton label="Undo (Ctrl+Z)" disabled={!ed.canUndo} onClick={ed.undo}><Undo2 className="size-5" /></IconButton>
        <IconButton label="Redo (Ctrl+Shift+Z)" disabled={!ed.canRedo} onClick={ed.redo}><Redo2 className="size-5" /></IconButton>
        <Button size="sm" icon={<Download className="size-4" />} disabled={!p.clips.length} onClick={() => { playerRef.current?.pause(); setExportOpen(true) }}><span className="hidden sm:inline">Export MP4</span></Button>
        <Menu label="Video options" items={[
          { label: 'Make a Reel cover from this moment', icon: <ImagePlus className="size-4" />, onSelect: makeCover, hidden: !p.clips.length },
          { label: `${showSafe ? 'Hide' : 'Show'} Instagram safe area`, icon: <SquareDashed className="size-4" />, onSelect: () => setShowSafe((v) => !v), hidden: !safe },
          { label: 'Duplicate video', icon: <Copy className="size-4" />, onSelect: async () => { await ed.save(); const c = await duplicateVideoProject({ ...p }); toast('Video duplicated'); nav(`/video/${c.id}`) } },
        ]} />
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Tools (desktop) */}
        {wide && (
          <aside className="flex w-[22rem] shrink-0 flex-col border-r border-cocoa/10 bg-paper">
            {tabs}
            <div key={tab} className="min-h-0 flex-1 overflow-y-auto">{panel}</div>
          </aside>
        )}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Stage */}
          <div ref={stageRef} className="relative min-h-[38dvh] flex-1 md:min-h-0">
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl bg-white shadow-soft ring-1 ring-cocoa/10" style={{ width: box.w, height: box.h }}
              onPointerDown={onStageDown} onPointerMove={onStageMove} onPointerUp={onStageUp} onPointerCancel={onStageUp}>
              <canvas ref={canvasRef} width={Math.round(p.width * PREVIEW_SCALE)} height={Math.round(p.height * PREVIEW_SCALE)} className="size-full touch-none" aria-label="Video preview" />
              {selOverlay && (() => {
                const b = elementBounds(selOverlay.el)
                return <div className="pointer-events-none absolute rounded-md outline-2 outline-dashed outline-cocoa" style={{ left: `${(b.x / p.width) * 100}%`, top: `${(b.y / p.height) * 100}%`, width: `${(b.w / p.width) * 100}%`, height: `${(b.h / p.height) * 100}%` }} />
              })()}
              {showSafe && safe && (
                <div className="pointer-events-none absolute inset-0 text-[0.6rem] text-white">
                  <div className="absolute inset-x-0 top-0 grid place-items-center bg-ink/35" style={{ height: `${(safe.top / p.height) * 100}%` }}>Instagram header</div>
                  <div className="absolute inset-x-0 bottom-0 grid place-items-center bg-ink/35" style={{ height: `${(safe.bottom / p.height) * 100}%` }}>Caption & buttons</div>
                  <div className="absolute right-0 bg-ink/25" style={{ top: `${(safe.top / p.height) * 100}%`, bottom: `${(safe.bottom / p.height) * 100}%`, width: `${(safe.right / p.width) * 100}%` }} />
                </div>
              )}
              {!p.clips.length && (
                <div className="absolute inset-0 grid place-items-center bg-cream/85 p-4 text-center">
                  <div className="space-y-3">
                    <p className="font-display text-lg text-cocoa-deep">Start with your clips</p>
                    <p className="text-[0.85rem] text-ink-soft">Behind the scenes, product close-ups, packing orders…<br />Drop videos here or pick them from your device.</p>
                    <AddClipsButton onFiles={addClips} busy={busy} />
                  </div>
                </div>
              )}
            </div>
          </div>
          {/* Transport */}
          <div className="flex shrink-0 items-center justify-center gap-2 bg-cream px-3 py-1.5">
            <IconButton label="Back to start" onClick={() => seek(0)} disabled={!p.clips.length}><SkipBack className="size-5" /></IconButton>
            <button type="button" onClick={toggle} disabled={!p.clips.length} aria-label={playing ? 'Pause (Space)' : 'Play (Space)'}
              className="grid size-12 place-items-center rounded-full bg-cocoa text-white shadow-stamp transition hover:bg-cocoa-deep disabled:opacity-40">
              {playing ? <Pause className="size-6" /> : <Play className="size-6 translate-x-px" />}
            </button>
            <span className="w-24 text-center font-display text-[0.85rem] tabular-nums text-cocoa-deep">{formatTime(time)}</span>
          </div>
          <Timeline ed={ed} time={time} seek={seek} />
          {/* Tools (mobile) */}
          {!wide && (
            <div className="flex max-h-[45dvh] min-h-0 flex-col border-t border-cocoa/10 bg-paper">
              {tabs}
              <div key={tab} className="safe-bottom min-h-0 flex-1 overflow-y-auto">{panel}</div>
            </div>
          )}
        </main>
      </div>
      <ExportVideoDialog open={exportOpen} onClose={() => setExportOpen(false)} ed={ed} beforeExport={() => playerRef.current?.pause()} />
    </div>
  )
}
