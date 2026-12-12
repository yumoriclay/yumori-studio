import { useLiveQuery } from 'dexie-react-hooks'
import { Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useToast } from '../../components/feedback'
import { Button, Chip, MediaImage, Modal, SearchInput } from '../../components/ui'
import { db } from '../../db/db'
import { ASSET_KIND_LABEL, PHOTO_VIEW_LABEL, type ID } from '../../db/types'
import { normalize } from '../../lib/format'
import { addImage } from '../../lib/media'
import type { ImageEl } from '../types'

export type PhotoSource = NonNullable<ImageEl['source']>
export interface PickedPhoto { mediaId: ID; source: PhotoSource; width?: number; height?: number }

/** Saves picked files as originals (never modified) and returns them. */
export async function importFiles(files: File[]): Promise<{ picked: PickedPhoto[]; errors: string[] }> {
  const picked: PickedPhoto[] = []
  const errors: string[] = []
  for (const f of files) {
    try {
      const mediaId = await addImage(f, { origin: 'upload' })
      const m = await db.media.get(mediaId)
      picked.push({ mediaId, source: { kind: 'upload' }, width: m?.width, height: m?.height })
    } catch (e) {
      errors.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return { picked, errors }
}

/** Photos uploaded into designs before (most recent first). */
function useRecentUploads() {
  return useLiveQuery(async () => {
    const ids = new Set<ID>()
    const designs = await db.designs.orderBy('updatedAt').reverse().limit(60).toArray()
    for (const d of designs) for (const p of d.pages) {
      if (p.background.kind === 'image') ids.add(p.background.mediaId)
      for (const e of p.elements) if (e.type === 'image' && e.mediaId && e.source?.kind === 'upload') ids.add(e.mediaId)
    }
    return [...ids].slice(0, 60)
  }, []) ?? []
}

/**
 * The three places a photo can come from: a new upload, the Product Library,
 * or Brand Assets. Used by the Insert panel and the "Replace photo" dialog.
 */
export function PhotoSources({ onPick, compact }: { onPick: (p: PickedPhoto) => void; compact?: boolean }) {
  const [tab, setTab] = useState<'upload' | 'products' | 'assets'>('products')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const recent = useRecentUploads()
  const products = useLiveQuery(() => db.products.filter((p) => !p.archived && p.photos.length > 0).toArray(), []) ?? []
  const assets = useLiveQuery(() => db.assets.orderBy('createdAt').reverse().toArray(), []) ?? []
  const nq = normalize(q.trim())
  const fp = useMemo(() => products.filter((p) => !nq || normalize(`${p.name} ${p.sku}`).includes(nq)).sort((a, b) => b.updatedAt - a.updatedAt), [products, nq])
  const fa = useMemo(() => assets.filter((a) => !nq || normalize(`${a.name} ${a.tags.join(' ')} ${ASSET_KIND_LABEL[a.kind]}`).includes(nq)), [assets, nq])

  const pickMedia = async (mediaId: ID, source: PhotoSource) => {
    const m = await db.media.get(mediaId)
    onPick({ mediaId, source, width: m?.width, height: m?.height })
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    const { picked, errors } = await importFiles(Array.from(files))
    setBusy(false)
    if (errors.length) toast(errors.join(' '), 'error')
    if (picked[0]) onPick(picked[0])
  }

  const grid = compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-4'
  const tile = 'group relative aspect-square overflow-hidden rounded-xl bg-cream ring-1 ring-cocoa/10 transition hover:ring-2 hover:ring-cocoa'

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5 overflow-x-auto">
        <Chip active={tab === 'products'} onClick={() => setTab('products')}>Products</Chip>
        <Chip active={tab === 'upload'} onClick={() => setTab('upload')}>Uploads</Chip>
        <Chip active={tab === 'assets'} onClick={() => setTab('assets')}>Brand assets</Chip>
      </div>
      {tab === 'upload' && (
        <>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = '' }} />
          <Button className="w-full" icon={<Upload className="size-4" />} loading={busy} onClick={() => input.current?.click()}>Upload a photo</Button>
          <p className="text-[0.75rem] text-ink-soft">Your original file is stored untouched. Tip: you can also drag photos straight onto the canvas.</p>
          {recent.length > 0 && <h4 className="eyebrow pt-1">Used in your designs</h4>}
          <div className={`grid gap-2 ${grid}`}>
            {recent.map((id) => (
              <button key={id} type="button" className={tile} onClick={() => pickMedia(id, { kind: 'upload' })} aria-label="Use this photo">
                <MediaImage id={id} className="size-full" />
              </button>
            ))}
          </div>
        </>
      )}
      {tab !== 'upload' && <SearchInput value={q} onChange={setQ} placeholder={tab === 'products' ? 'Search products…' : 'Search assets…'} />}
      {tab === 'products' && (
        fp.length === 0
          ? <p className="py-6 text-center text-[0.85rem] text-ink-soft">No product photos yet. Add photos in the Product Library, or upload one here.</p>
          : <div className="space-y-3">
            {fp.map((p) => (
              <div key={p.id}>
                <div className="mb-1 truncate font-display text-[0.82rem] text-cocoa-deep">{p.name}</div>
                <div className={`grid gap-2 ${grid}`}>
                  {p.photos.map((ph) => (
                    <button key={ph.mediaId} type="button" className={tile} title={PHOTO_VIEW_LABEL[ph.view]} onClick={() => pickMedia(ph.mediaId, { kind: 'product', refId: p.id })}>
                      <MediaImage id={ph.mediaId} className="size-full" />
                      <span className="absolute inset-x-1 bottom-1 truncate rounded-full bg-paper/90 px-1.5 text-[0.62rem]">{PHOTO_VIEW_LABEL[ph.view]}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
      )}
      {tab === 'assets' && (
        <div className={`grid gap-2 ${grid}`}>
          {fa.map((a) => (
            <button key={a.id} type="button" className={`${tile} checker`} title={a.name} onClick={() => pickMedia(a.mediaId, { kind: 'asset', refId: a.id })}>
              <MediaImage id={a.mediaId} fit="contain" className="size-full p-1.5" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function PhotoPickerModal({ open, onClose, onPick, title = 'Choose a photo' }: { open: boolean; onClose: () => void; onPick: (p: PickedPhoto) => void; title?: string }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="lg">
      <PhotoSources onPick={(p) => { onPick(p); onClose() }} />
    </Modal>
  )
}
