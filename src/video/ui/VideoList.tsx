import { useLiveQuery } from 'dexie-react-hooks'
import { Clapperboard, Copy, Film, Heart, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Menu } from '../../components/Menu'
import { useConfirm, useToast } from '../../components/feedback'
import { Button, EmptyState, Field, Modal } from '../../components/ui'
import { db } from '../../db/db'
import { relativeTime } from '../../lib/format'
import { useBlobUrl } from '../../design/templateThumbs'
import { createVideoProject, deleteVideoProject, duplicateVideoProject } from '../store'
import { formatTime, totalDuration } from '../timeline'
import { VIDEO_FORMATS, getVideoFormat, type VideoProject } from '../types'

function VideoCard({ v }: { v: VideoProject }) {
  const url = useBlobUrl(v.thumb)
  const nav = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()
  const [rename, setRename] = useState<string | null>(null)
  return (
    <div className="group relative">
      <button type="button" onClick={() => nav(`/video/${v.id}`)} className="block w-full overflow-hidden rounded-2xl bg-paper text-left shadow-soft ring-1 ring-cocoa/10 transition hover:-translate-y-0.5 hover:shadow-lift">
        <div className="relative grid place-items-center overflow-hidden bg-cream" style={{ aspectRatio: '4/5' }}>
          {url ? <img src={url} alt="" className="size-full object-contain" loading="lazy" /> : <Film className="size-8 text-blush" />}
          <span className="absolute bottom-2 right-2 rounded-full bg-cocoa/85 px-2 py-0.5 text-[0.68rem] font-semibold text-white">{formatTime(totalDuration(v.clips), 0)}</span>
        </div>
        <div className="px-3 py-2">
          <div className="truncate font-display text-[0.88rem] text-cocoa-deep">{v.name}</div>
          <div className="truncate text-[0.7rem] text-ink-soft">{getVideoFormat(v.formatId).label} · {v.clips.length} clip{v.clips.length === 1 ? '' : 's'} · {relativeTime(v.updatedAt)}</div>
        </div>
      </button>
      <button type="button" onClick={() => db.videoProjects.update(v.id, { favorite: !v.favorite })} aria-pressed={v.favorite} aria-label={v.favorite ? 'Remove from favorites' : 'Add to favorites'}
        className={`absolute left-2 top-2 grid size-8 place-items-center rounded-full bg-paper/90 shadow-soft ${v.favorite ? 'text-rose' : 'text-cocoa/60 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
        <Heart className={`size-4 ${v.favorite ? 'fill-current' : ''}`} />
      </button>
      <Menu className="absolute right-2 top-2 rounded-full bg-paper/90 shadow-soft" label={`Actions for ${v.name}`} items={[
        { label: 'Open', icon: <Pencil className="size-4" />, onSelect: () => nav(`/video/${v.id}`) },
        { label: 'Rename', icon: <Pencil className="size-4" />, onSelect: () => setRename(v.name) },
        { label: 'Duplicate', icon: <Copy className="size-4" />, onSelect: async () => { await duplicateVideoProject(v); toast('Video duplicated') } },
        { label: 'Delete…', icon: <Trash2 className="size-4" />, danger: true, onSelect: async () => {
          if (await confirm({ title: `Delete “${v.name}”?`, message: 'The video project is removed from this device. Clips still used by other videos are kept. Exported MP4 files you downloaded are not affected.', confirmLabel: 'Delete video', danger: true })) {
            await deleteVideoProject(v); toast('Video deleted')
          }
        } },
      ]} />
      <Modal open={rename !== null} onClose={() => setRename(null)} title="Rename video" size="sm" footer={<>
        <Button variant="ghost" onClick={() => setRename(null)}>Cancel</Button>
        <Button onClick={async () => { await db.videoProjects.update(v.id, { name: rename!.trim() || v.name }); setRename(null) }}>Save</Button>
      </>}>
        <Field label="Name"><input className="field" value={rename ?? ''} onChange={(e) => setRename(e.target.value)} data-autofocus /></Field>
      </Modal>
    </div>
  )
}

export function NewVideoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [format, setFormat] = useState('reel')
  const [busy, setBusy] = useState(false)
  const nav = useNavigate()
  return (
    <Modal open={open} onClose={onClose} title="New video" footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} icon={<Plus className="size-4" />} onClick={async () => { setBusy(true); const id = await createVideoProject(format); nav(`/video/${id}`) }} data-autofocus>Create</Button>
    </>}>
      <Field label="Shape">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {VIDEO_FORMATS.map((f) => (
            <label key={f.id} className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl px-3 py-3 ring-1 ${format === f.id ? 'bg-petal ring-cocoa' : 'bg-cream ring-cocoa/10'}`}>
              <input type="radio" name="vf" className="sr-only" checked={format === f.id} onChange={() => setFormat(f.id)} />
              <span className="rounded-md border-2 border-cocoa" style={{ width: 28, height: 28 * (f.height / f.width) > 50 ? 50 : 28 * (f.height / f.width) }} />
              <span className="text-center text-[0.8rem] text-cocoa-deep">{f.label}</span>
            </label>
          ))}
        </div>
      </Field>
      <p className="mt-3 text-[0.8rem] text-ink-soft">Reels and Stories are 1080×1920. You can add clips, a YUMORI frame, stickers, text, sound effects and your own music next.</p>
    </Modal>
  )
}

export function VideoList({ onNew }: { onNew: () => void }) {
  const videos = useLiveQuery(() => db.videoProjects.orderBy('updatedAt').reverse().toArray(), [])
  if (!videos) return <div className="skeleton h-40 rounded-2xl" />
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <Clapperboard className="size-6 text-cocoa" />
        <p className="min-w-0 flex-1 text-[0.88rem] text-ink-soft">Short videos for Reels and Stories: trim clips, change speed, add fades, a YUMORI frame, stickers, cute sound effects and your music — then export an MP4.</p>
        <Button icon={<Plus className="size-4" />} onClick={onNew}>New video</Button>
      </div>
      {videos.length
        ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{videos.map((v) => <VideoCard key={v.id} v={v} />)}</div>
        : <EmptyState title="No videos yet" decor="mushroom" action={<Button icon={<Plus className="size-4" />} onClick={onNew}>New video</Button>}>Film a little behind-the-scenes moment and make it cute here.</EmptyState>}
    </div>
  )
}
