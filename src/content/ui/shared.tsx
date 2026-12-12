import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, Film, Hash, Heart, Save, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../../components/feedback'
import { Button, EmptyState, Modal, SearchInput } from '../../components/ui'
import { db } from '../../db/db'
import type { ID } from '../../db/types'
import { useBlobUrl } from '../../design/templateThumbs'
import type { Design } from '../../design/types'
import { normalize } from '../../lib/format'
import type { VideoProject } from '../../video/types'
import { HASHTAG_LIMIT, formatTags, parseTags } from '../captionKit'
import { saveHashtagGroup } from '../store'
import { CAPTION_CATEGORIES, CAPTION_LANGS, type Caption } from '../types'

export const IG_CAPTION_LIMIT = 2200

/** Caption + hashtags as they'd be pasted into Instagram. */
export const fullCaption = (caption: string, hashtags: string) => [caption.trim(), formatTags(parseTags(hashtags))].filter(Boolean).join('\n\n')

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older browsers / insecure contexts.
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

export function CopyButton({ text, label = 'Copy caption', size = 'sm' }: { text: string; label?: string; size?: 'sm' | 'md' }) {
  const toast = useToast()
  const [done, setDone] = useState(false)
  return (
    <Button variant="outline" size={size} disabled={!text.trim()} icon={done ? <Check className="size-4" /> : <Copy className="size-4" />}
      onClick={async () => {
        if (await copyText(text)) { setDone(true); setTimeout(() => setDone(false), 1500); toast('Copied — paste it into Instagram') }
        else toast('Could not copy. Select the text and copy it by hand.', 'error')
      }}>
      {done ? 'Copied' : label}
    </Button>
  )
}

/** Caption textarea with Instagram's length limit shown. */
export function CaptionTextarea({ value, onChange, rows = 8, label = 'Caption', id }: { value: string; onChange: (v: string) => void; rows?: number; label?: string; id?: string }) {
  const n = value.length
  return (
    <label className="block">
      <span className="label flex justify-between"><span>{label}</span>
        <span className={`font-body text-[0.75rem] font-normal tabular-nums ${n > IG_CAPTION_LIMIT ? 'text-danger' : 'text-ink-soft'}`}>{n.toLocaleString()} / {IG_CAPTION_LIMIT.toLocaleString()}</span>
      </span>
      <textarea id={id} className="field min-h-24 resize-y leading-relaxed" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Write your caption…" />
      {n > IG_CAPTION_LIMIT && <p className="mt-1 text-[0.78rem] text-danger">Instagram captions can be up to {IG_CAPTION_LIMIT.toLocaleString()} characters — please shorten it.</p>}
    </label>
  )
}

/** Hashtag input with count, saved groups and an optional "suggest" action. */
export function HashtagField({ value, onChange, onSuggest }: { value: string; onChange: (v: string) => void; onSuggest?: () => void }) {
  const groups = useLiveQuery(() => db.hashtagGroups.orderBy('name').toArray(), []) ?? []
  const toast = useToast()
  const tags = parseTags(value)
  const [naming, setNaming] = useState<string | null>(null)
  const addGroup = (id: string) => {
    const g = groups.find((x) => x.id === id)
    if (!g) return
    onChange(formatTags(parseTags(`${value} ${g.tags.join(' ')}`)))
  }
  return (
    <div>
      <span className="label flex justify-between"><span>Hashtags</span>
        <span className={`font-body text-[0.75rem] font-normal tabular-nums ${tags.length > HASHTAG_LIMIT ? 'text-[#9a6a12]' : 'text-ink-soft'}`}>{tags.length} hashtag{tags.length === 1 ? '' : 's'}</span>
      </span>
      <textarea className="field resize-y" rows={2} value={value} onChange={(e) => onChange(e.target.value)} placeholder="#yumoriclay #clayart" aria-label="Hashtags" />
      {tags.length > HASHTAG_LIMIT && (
        <p className="mt-1 text-[0.78rem] text-[#9a6a12]">Instagram now allows up to {HASHTAG_LIMIT} hashtags per post — extra ones may be refused when you post.</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {onSuggest && <Button size="sm" variant="outline" icon={<Wand2 className="size-4" />} onClick={onSuggest}>Suggest hashtags</Button>}
        {groups.length > 0 && (
          <select className="field w-auto py-1.5 text-[0.85rem]" aria-label="Add a saved hashtag group" value="" onChange={(e) => addGroup(e.target.value)}>
            <option value="">Add a saved group…</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.tags.length})</option>)}
          </select>
        )}
        {tags.length > 0 && (
          <Button size="sm" variant="ghost" icon={<Save className="size-4" />} onClick={() => setNaming('')}>Save as group</Button>
        )}
      </div>
      <Modal open={naming !== null} onClose={() => setNaming(null)} title="Save as hashtag group" size="sm"
        footer={<>
          <Button variant="ghost" onClick={() => setNaming(null)}>Cancel</Button>
          <Button disabled={!naming?.trim()} onClick={async () => {
            const name = naming!.trim()
            await saveHashtagGroup({ name, tags })
            setNaming(null)
            toast(`Saved group "${name}"`)
          }}>Save group</Button>
        </>}>
        <label className="block"><span className="label">Group name</span>
          <input className="field" value={naming ?? ''} onChange={(e) => setNaming(e.target.value)} placeholder="e.g. Restock" data-autofocus />
        </label>
        <p className="mt-2 text-[0.82rem] text-[#5d7fa0]">{formatTags(tags)}</p>
      </Modal>
    </div>
  )
}

/* ───────────── Pickers ───────────── */

export function CaptionPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (c: Caption) => void }) {
  const captions = useLiveQuery(() => db.captions.orderBy('updatedAt').reverse().toArray(), []) ?? []
  const [q, setQ] = useState('')
  const nq = normalize(q)
  const list = captions.filter((c) => !nq || normalize(`${c.title} ${c.text} ${c.hashtags}`).includes(nq))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite))
  return (
    <Modal open={open} onClose={onClose} title="Pick a saved caption" size="lg">
      <SearchInput value={q} onChange={setQ} placeholder="Search your captions…" />
      <div className="mt-4 space-y-2.5">
        {list.length === 0 && <EmptyState title={captions.length ? 'No captions match' : 'No saved captions yet'} decor="cloud">Write one in Caption Studio and press “Save to library”.</EmptyState>}
        {list.map((c) => (
          <button key={c.id} type="button" onClick={() => { onPick(c); onClose() }}
            className="block w-full rounded-2xl bg-cream/70 p-3.5 text-left ring-1 ring-cocoa/10 transition hover:bg-petal/60">
            <span className="flex items-center gap-2 font-display text-[0.92rem] text-cocoa-deep">
              {c.favorite && <Heart className="size-3.5 fill-rose text-rose" />}{c.title || 'Untitled caption'}
              <span className="ml-auto text-[0.72rem] text-ink-soft">{CAPTION_CATEGORIES.find((x) => x.id === c.category)?.label} · {CAPTION_LANGS.find((x) => x.id === c.lang)?.label}</span>
            </span>
            <span className="mt-1 line-clamp-3 whitespace-pre-line text-[0.85rem] text-ink-soft">{c.text}</span>
          </button>
        ))}
      </div>
    </Modal>
  )
}

function Thumb({ blob, alt, video }: { blob?: Blob; alt: string; video?: boolean }) {
  const url = useBlobUrl(blob)
  return (
    <span className="grid aspect-[4/5] w-full place-items-center overflow-hidden rounded-xl bg-petal/50">
      {url ? <img src={url} alt={alt} className="size-full object-contain" /> : video ? <Film className="size-6 text-cocoa/50" /> : <Hash className="size-6 text-cocoa/40" />}
    </span>
  )
}

/** Chooses one of the saved designs or video projects. */
export function WorkPicker({ open, onClose, kind, onPick, selected }: {
  open: boolean; onClose: () => void; kind: 'design' | 'video'; selected?: ID | null
  onPick: (item: Design | VideoProject) => void
}) {
  const items = useLiveQuery(async () => kind === 'design'
    ? (await db.designs.orderBy('updatedAt').reverse().toArray()).filter((d) => d.status !== 'archived')
    : await db.videoProjects.orderBy('updatedAt').reverse().toArray(), [kind]) ?? []
  const [q, setQ] = useState('')
  const nq = normalize(q)
  const list = (items as (Design | VideoProject)[]).filter((d) => !nq || normalize(d.name).includes(nq))
  return (
    <Modal open={open} onClose={onClose} title={kind === 'design' ? 'Link a design' : 'Link a video'} size="lg">
      <SearchInput value={q} onChange={setQ} placeholder={`Search ${kind === 'design' ? 'designs' : 'videos'}…`} />
      {list.length === 0
        ? <div className="mt-4"><EmptyState title={items.length ? 'Nothing matches' : kind === 'design' ? 'No designs yet' : 'No videos yet'} decor="cloud">{kind === 'design' ? 'Make one in Design Studio first.' : 'Make one in Design Studio → Videos first.'}</EmptyState></div>
        : (
          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
            {list.map((d) => (
              <button key={d.id} type="button" aria-pressed={selected === d.id} onClick={() => { onPick(d); onClose() }}
                className={`rounded-2xl p-1.5 text-left ring-1 transition hover:bg-petal/60 ${selected === d.id ? 'bg-petal ring-2 ring-cocoa' : 'ring-cocoa/10'}`}>
                <Thumb blob={d.thumb} alt="" video={kind === 'video'} />
                <span className="mt-1 block truncate px-0.5 text-[0.78rem] text-cocoa-deep">{d.name}</span>
              </button>
            ))}
          </div>
        )}
    </Modal>
  )
}

export function WorkThumb({ blob, video }: { blob?: Blob; video?: boolean }) {
  return <span className="block w-12 shrink-0"><Thumb blob={blob} alt="" video={video} /></span>
}
