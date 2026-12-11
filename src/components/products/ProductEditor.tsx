import { useLiveQuery } from 'dexie-react-hooks'
import { ImagePlus, Star, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { db } from '../../db/db'
import {
  PHOTO_VIEWS, PHOTO_VIEW_LABEL, PRODUCT_STATUSES, PRODUCT_STATUS_LABEL, type ID, type PhotoView, type Product,
} from '../../db/types'
import { usePreferences } from '../../hooks/usePreferences'
import { addImage, releaseMedia } from '../../lib/media'
import { emptyProduct, nextSku, saveProduct } from '../../lib/products'
import { useConfirm, useToast } from '../feedback'
import { Button, Field, IconButton, MediaImage, Modal, ProgressBar } from '../ui'

interface Props {
  /** Product to edit, or null to create a new one. */
  product: Product | null
  open: boolean
  onClose: () => void
  onManageCategories: () => void
}

export function ProductEditor({ product, open, onClose, onManageCategories }: Props) {
  const toast = useToast()
  const confirm = useConfirm()
  const prefs = usePreferences()
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []) ?? []
  const [draft, setDraft] = useState<Product>(() => product ?? emptyProduct())
  const [initial, setInitial] = useState('')
  const uploaded = useRef<ID[]>([])
  const removed = useRef<ID[]>([])
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    uploaded.current = []
    removed.current = []
    setError('')
    ;(async () => {
      const base = product ? structuredClone(product) : { ...emptyProduct(), sku: await nextSku() }
      setDraft(base)
      setInitial(JSON.stringify(base))
    })()
  }, [open, product])

  const set = <K extends keyof Product>(k: K, v: Product[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const dirty = JSON.stringify(draft) !== initial

  async function close() {
    if (dirty && !(await confirm({ title: 'Discard changes?', message: 'Your changes to this product have not been saved.', confirmLabel: 'Discard', danger: true }))) return
    // Photos uploaded during this edit and never saved are cleaned up.
    if (uploaded.current.length) await releaseMedia(uploaded.current)
    onClose()
  }

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files)
    if (!list.length) return
    setUploading({ done: 0, total: list.length })
    const errors: string[] = []
    for (let i = 0; i < list.length; i++) {
      try {
        const id = await addImage(list[i])
        uploaded.current.push(id)
        setDraft((d) => {
          const used = new Set(d.photos.map((p) => p.view))
          const view: PhotoView = !used.has('main') ? 'main' : (PHOTO_VIEWS.find((v) => !used.has(v)) ?? 'detail')
          return { ...d, photos: [...d.photos, { mediaId: id, view }] }
        })
      } catch (e) {
        errors.push((e as Error).message)
      }
      setUploading({ done: i + 1, total: list.length })
    }
    setUploading(null)
    if (errors.length) toast(errors.join(' '), 'error')
  }

  function setView(idx: number, view: PhotoView) {
    setDraft((d) => ({
      ...d,
      photos: d.photos.map((p, i) => (i === idx ? { ...p, view } : view === 'main' && p.view === 'main' ? { ...p, view: 'detail' } : p)),
    }))
  }

  function makeMain(idx: number) {
    setDraft((d) => {
      const photos = d.photos.map((p) => (p.view === 'main' ? { ...p, view: 'detail' as PhotoView } : p))
      const [m] = photos.splice(idx, 1)
      return { ...d, photos: [{ ...m, view: 'main' }, ...photos] }
    })
  }

  function removePhoto(idx: number) {
    setDraft((d) => {
      const p = d.photos[idx]
      removed.current.push(p.mediaId)
      const photos = d.photos.filter((_, i) => i !== idx)
      if (p.view === 'main' && photos[0]) photos[0] = { ...photos[0], view: 'main' }
      return { ...d, photos }
    })
  }

  async function save() {
    if (!draft.name.trim()) { setError('Please give the product a name.'); return }
    if (draft.sku.trim()) {
      const clash = await db.products.where('sku').equals(draft.sku.trim()).filter((p) => p.id !== draft.id).first()
      if (clash) { setError(`SKU "${draft.sku}" is already used by "${clash.name}".`); return }
    }
    setSaving(true)
    try {
      await saveProduct(draft, removed.current)
      uploaded.current = []
      toast(product ? 'Product saved' : 'Product added to your library')
      onClose()
    } catch (e) {
      setError(`Could not save: ${(e as Error).message}`)
    } finally {
      setSaving(false)
    }
  }

  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Number(v)))

  return (
    <Modal open={open} onClose={close} title={product ? 'Edit product' : 'Add product'} size="lg"
      footer={<>
        {error && <p role="alert" className="mr-auto self-center text-[0.88rem] text-danger">{error}</p>}
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button onClick={save} loading={saving} disabled={!!uploading}>{product ? 'Save changes' : 'Add product'}</Button>
      </>}>
      <div className="grid gap-6 md:grid-cols-[1fr_1.15fr]">
        {/* Photos */}
        <section aria-label="Photos">
          <div className="mb-2 flex items-center justify-between">
            <span className="label mb-0">Photos</span>
            <span className="text-[0.78rem] text-ink-soft">Originals are kept untouched</span>
          </div>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files) }}
            className="grid grid-cols-2 gap-2.5">
            {draft.photos.map((ph, i) => (
              <figure key={ph.mediaId + i} className="group relative overflow-hidden rounded-2xl bg-cream ring-1 ring-cocoa/10">
                <MediaImage id={ph.mediaId} className="aspect-square w-full" />
                <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  {ph.view !== 'main' && (
                    <IconButton label="Make main photo" onClick={() => makeMain(i)} className="size-8 bg-paper/90"><Star className="size-4" /></IconButton>
                  )}
                  <IconButton label="Remove photo" onClick={() => removePhoto(i)} className="size-8 bg-paper/90 text-danger"><Trash2 className="size-4" /></IconButton>
                </div>
                <select aria-label="Photo view" value={ph.view} onChange={(e) => setView(i, e.target.value as PhotoView)}
                  className={`absolute inset-x-1.5 bottom-1.5 rounded-full border-0 px-2.5 py-1 font-display text-[0.75rem] ${ph.view === 'main' ? 'bg-cocoa text-white' : 'bg-paper/95 text-cocoa-deep'}`}>
                  {PHOTO_VIEWS.map((v) => <option key={v} value={v}>{PHOTO_VIEW_LABEL[v]}</option>)}
                </select>
              </figure>
            ))}
            <button type="button" onClick={() => fileInput.current?.click()} disabled={!!uploading}
              className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-cocoa/30 bg-paper text-cocoa transition hover:border-cocoa/60 hover:bg-petal/40">
              <ImagePlus className="size-7" />
              <span className="font-display text-[0.85rem]">Add photos</span>
              <span className="text-[0.7rem] text-ink-soft">or drop them here</span>
            </button>
          </div>
          <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files ?? []); e.target.value = '' }} />
          {uploading && <div className="mt-3"><ProgressBar value={uploading.done / uploading.total} label={`Saving photos ${uploading.done}/${uploading.total}`} /></div>}
          <p className="mt-3 text-[0.78rem] text-ink-soft">Views: main, detail, close-up, packaging and lifestyle. The main photo is used first in designs.</p>
        </section>

        {/* Details */}
        <section className="grid grid-cols-2 gap-3.5" aria-label="Details">
          <Field label="Product name *" className="col-span-2">
            <input className="field" value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Onigiri Friend Charm" data-autofocus />
          </Field>
          <Field label="SKU / ID">
            <input className="field" value={draft.sku} onChange={(e) => set('sku', e.target.value)} />
          </Field>
          <Field label="Category">
            <div className="flex gap-1">
              <select className="field" value={draft.categoryId ?? ''} onChange={(e) => set('categoryId', e.target.value || null)}>
                <option value="">No category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <button type="button" onClick={onManageCategories} className="mt-1 text-[0.78rem] text-cocoa underline-offset-2 hover:underline">Manage categories</button>
          </Field>
          <Field label={`Price (${prefs.currency})`}>
            <input className="field" type="number" inputMode="decimal" min={0} value={draft.price ?? ''} onChange={(e) => set('price', num(e.target.value))} placeholder="45000" />
          </Field>
          <Field label="Stock" hint="Leave empty if not tracked">
            <input className="field" type="number" inputMode="numeric" min={0} step={1} value={draft.stock ?? ''} onChange={(e) => set('stock', num(e.target.value))} />
          </Field>
          <Field label="Status" className="col-span-2">
            <div className="flex flex-wrap gap-1.5">
              {PRODUCT_STATUSES.map((s) => (
                <button key={s} type="button" onClick={() => set('status', s)} aria-pressed={draft.status === s}
                  className={`rounded-full px-3 py-1.5 font-display text-[0.82rem] transition ${draft.status === s ? 'bg-cocoa text-white' : 'bg-cream text-cocoa-deep ring-1 ring-cocoa/15 hover:bg-petal'}`}>
                  {PRODUCT_STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Short description" className="col-span-2" hint="One line — great for captions and design subtitles">
            <input className="field" value={draft.shortDescription} onChange={(e) => set('shortDescription', e.target.value)} maxLength={160} />
          </Field>
          <Field label="Description" className="col-span-2">
            <textarea className="field min-h-24" value={draft.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
          <Field label="Material"><input className="field" value={draft.material} onChange={(e) => set('material', e.target.value)} placeholder="Polymer clay, UV resin" /></Field>
          <Field label="Color"><input className="field" value={draft.color} onChange={(e) => set('color', e.target.value)} placeholder="Pink, cream" /></Field>
          <Field label="Size" className="col-span-2"><input className="field" value={draft.size} onChange={(e) => set('size', e.target.value)} placeholder="approx. 5 × 4.5 cm" /></Field>
          <Field label="Notes" className="col-span-2"><textarea className="field min-h-20" value={draft.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Private notes (not shown in designs)" /></Field>
        </section>
      </div>
    </Modal>
  )
}
