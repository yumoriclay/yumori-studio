import { useLiveQuery } from 'dexie-react-hooks'
import { Download, Eye, Folder as FolderIcon, FolderPlus, Heart, Pencil, Trash2, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { db, uid } from '../../db/db'
import { ASSET_KINDS, ASSET_KIND_LABEL, type AssetKind, type BrandAsset, type ID } from '../../db/types'
import { downloadBlob } from '../../lib/backup'
import { deleteAsset, uploadAssets } from '../../lib/assets'
import { normalize } from '../../lib/format'
import { formatBytes } from '../../lib/media'
import { Menu } from '../Menu'
import { useConfirm, useToast } from '../feedback'
import { Button, Chip, EmptyState, Field, MediaImage, Modal, ProgressBar, SearchInput } from '../ui'

type FolderFilter = 'all' | 'unfiled' | ID

export function AssetLibrary() {
  const assets = useLiveQuery(() => db.assets.orderBy('createdAt').reverse().toArray(), [])
  const folders = useLiveQuery(() => db.folders.orderBy('name').toArray(), []) ?? []
  const toast = useToast()
  const confirm = useConfirm()

  const [q, setQ] = useState('')
  const [kind, setKind] = useState<AssetKind | 'all' | 'favorites'>('all')
  const [folder, setFolder] = useState<FolderFilter>('all')
  const [preview, setPreview] = useState<BrandAsset | null>(null)
  const [editing, setEditing] = useState<BrandAsset | null>(null)
  const [folderDialog, setFolderDialog] = useState<{ id?: ID; name: string } | null>(null)
  const [upload, setUpload] = useState<{ files: File[]; kind: AssetKind; folderId: ID | null } | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const list = useMemo(() => {
    const nq = normalize(q.trim())
    return (assets ?? []).filter((a) =>
      (kind === 'all' || (kind === 'favorites' ? a.favorite : a.kind === kind)) &&
      (folder === 'all' || (folder === 'unfiled' ? !a.folderId : a.folderId === folder)) &&
      (!nq || normalize(`${a.name} ${a.tags.join(' ')} ${ASSET_KIND_LABEL[a.kind]}`).includes(nq)))
  }, [assets, q, kind, folder])

  const kindCount = (k: AssetKind) => assets?.filter((a) => a.kind === k).length ?? 0

  function chooseFiles(files: FileList | null) {
    if (!files?.length) return
    setUpload({
      files: Array.from(files),
      kind: kind !== 'all' && kind !== 'favorites' ? kind : 'element',
      folderId: folder !== 'all' && folder !== 'unfiled' ? folder : null,
    })
  }

  async function doUpload() {
    if (!upload) return
    setProgress(0)
    const { added, errors } = await uploadAssets(upload.files, upload.kind, upload.folderId, (d) => setProgress(d / upload.files.length))
    setProgress(null)
    setUpload(null)
    if (added) toast(`${added} asset${added > 1 ? 's' : ''} added`)
    if (errors.length) toast(errors.join(' '), 'error')
  }

  async function saveFolder() {
    if (!folderDialog) return
    const name = folderDialog.name.trim()
    if (!name) return
    if (folderDialog.id) await db.folders.update(folderDialog.id, { name })
    else {
      const id = uid()
      await db.folders.add({ id, name, createdAt: Date.now() })
      setFolder(id)
    }
    setFolderDialog(null)
  }

  async function removeFolder(id: ID) {
    const f = folders.find((x) => x.id === id)
    const n = assets?.filter((a) => a.folderId === id).length ?? 0
    if (!f || !(await confirm({ title: `Delete folder "${f.name}"?`, message: n ? `The ${n} asset${n > 1 ? 's' : ''} inside will move to "Unfiled". No files are deleted.` : 'The folder is empty.', confirmLabel: 'Delete folder', danger: true }))) return
    await db.transaction('rw', db.folders, db.assets, async () => {
      await db.assets.where('folderId').equals(id).modify({ folderId: null })
      await db.folders.delete(id)
    })
    setFolder('all')
  }

  async function onDelete(a: BrandAsset) {
    const ok = await confirm({
      title: `Delete "${a.name}"?`,
      message: a.builtIn
        ? 'This is original YUMORI CLAY artwork. You can bring it back any time from Settings → Restore built-in brand assets.'
        : 'The uploaded file is removed from the studio unless another item still uses it.',
      confirmLabel: 'Delete', danger: true,
    })
    if (!ok) return
    await deleteAsset(a)
    toast('Asset deleted')
  }

  async function downloadOriginal(a: BrandAsset) {
    const m = await db.media.get(a.mediaId)
    if (m) downloadBlob(m.blob, m.name)
  }

  return (
    <>
      <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Search assets or tags…" className="sm:max-w-sm sm:flex-1" />
        <div className="flex gap-2 sm:ml-auto">
          <Button variant="outline" icon={<FolderPlus className="size-4" />} onClick={() => setFolderDialog({ name: '' })}>New folder</Button>
          <Button icon={<Upload className="size-4" />} onClick={() => fileInput.current?.click()}>Upload</Button>
          <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => { chooseFiles(e.target.files); e.target.value = '' }} />
        </div>
      </div>

      <div className="-mx-4 mb-2 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip active={kind === 'all'} onClick={() => setKind('all')} count={assets?.length}>All</Chip>
        <Chip active={kind === 'favorites'} onClick={() => setKind('favorites')}><Heart className="size-3.5" />Favorites</Chip>
        {ASSET_KINDS.map((k) => <Chip key={k} active={kind === k} onClick={() => setKind(k)} count={kindCount(k)}>{ASSET_KIND_LABEL[k]}</Chip>)}
      </div>
      <div className="-mx-4 mb-5 flex items-center gap-2 overflow-x-auto px-4 pb-1 text-[0.85rem] sm:mx-0 sm:flex-wrap sm:px-0">
        <span className="eyebrow shrink-0">Folders</span>
        {(['all', 'unfiled'] as const).map((f) => (
          <button key={f} onClick={() => setFolder(f)} className={`shrink-0 rounded-full px-3 py-1 ${folder === f ? 'bg-lavender text-ink' : 'text-ink-soft hover:bg-lavender-light'}`}>{f === 'all' ? 'All folders' : 'Unfiled'}</button>
        ))}
        {folders.map((f) => (
          <span key={f.id} className={`flex shrink-0 items-center rounded-full ${folder === f.id ? 'bg-lavender text-ink' : 'text-ink-soft hover:bg-lavender-light'}`}>
            <button onClick={() => setFolder(f.id)} className="py-1 pl-3 pr-1"><FolderIcon className="mr-1 inline size-3.5 -translate-y-px" />{f.name}</button>
            {folder === f.id && (<>
              <button aria-label={`Rename folder ${f.name}`} title="Rename" onClick={() => setFolderDialog({ id: f.id, name: f.name })} className="rounded-full p-1 hover:bg-white/60"><Pencil className="size-3.5" /></button>
              <button aria-label={`Delete folder ${f.name}`} title="Delete folder" onClick={() => removeFolder(f.id)} className="mr-1 rounded-full p-1 text-danger hover:bg-white/60"><Trash2 className="size-3.5" /></button>
            </>)}
            {folder !== f.id && <span className="pr-2" />}
          </span>
        ))}
      </div>

      {!assets ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">{Array.from({ length: 12 }, (_, i) => <div key={i} className="skeleton aspect-square rounded-3xl" />)}</div>
      ) : list.length === 0 ? (
        <EmptyState title={assets.length ? 'No matching assets' : 'Your asset library is empty'} decor="ribbon"
          action={<Button icon={<Upload className="size-4" />} onClick={() => fileInput.current?.click()}>Upload assets</Button>}>
          {assets.length ? 'Try another search, type or folder.' : 'Upload logos, stickers, frames and textures to reuse them in every design.'}
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3.5 lg:grid-cols-5 xl:grid-cols-6">
          {list.map((a) => (
            <li key={a.id} className="card group relative overflow-hidden">
              <button type="button" onClick={() => setPreview(a)} className="block w-full text-left" aria-label={`Preview ${a.name}`}>
                <div className="checker p-2.5">
                  <MediaImage id={a.mediaId} alt={a.name} fit="contain" className="aspect-square w-full" />
                </div>
                <div className="px-2.5 pb-2.5 pt-2">
                  <p className="truncate text-[0.82rem] font-medium text-ink">{a.name}</p>
                  <p className="text-[0.7rem] text-ink-soft">{ASSET_KIND_LABEL[a.kind]}{a.builtIn && ' · Original'}</p>
                </div>
              </button>
              <button type="button" aria-label={a.favorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={a.favorite}
                onClick={() => db.assets.update(a.id, { favorite: !a.favorite })}
                className={`absolute left-1.5 top-1.5 grid size-8 place-items-center rounded-full bg-paper/90 shadow-soft transition ${a.favorite ? 'text-rose' : 'text-cocoa/50 sm:opacity-0 sm:group-hover:opacity-100'}`}>
                <Heart className="size-4" fill={a.favorite ? 'currentColor' : 'none'} />
              </button>
              <Menu className="absolute right-1.5 top-1.5" items={[
                { label: 'Preview', icon: <Eye className="size-4" />, onSelect: () => setPreview(a) },
                { label: 'Edit details', icon: <Pencil className="size-4" />, onSelect: () => setEditing(a) },
                { label: 'Download original', icon: <Download className="size-4" />, onSelect: () => downloadOriginal(a) },
                { label: 'Delete', icon: <Trash2 className="size-4" />, onSelect: () => onDelete(a), danger: true },
              ]} />
            </li>
          ))}
        </ul>
      )}

      {/* Upload options */}
      <Modal open={!!upload} onClose={() => progress === null && setUpload(null)} title={`Upload ${upload?.files.length ?? 0} file${upload?.files.length === 1 ? '' : 's'}`} size="sm"
        footer={<>
          <Button variant="ghost" onClick={() => setUpload(null)} disabled={progress !== null}>Cancel</Button>
          <Button onClick={doUpload} loading={progress !== null}>Upload</Button>
        </>}>
        {upload && (
          <div className="space-y-4">
            <Field label="Asset type">
              <select className="field" value={upload.kind} onChange={(e) => setUpload({ ...upload, kind: e.target.value as AssetKind })}>
                {ASSET_KINDS.map((k) => <option key={k} value={k}>{ASSET_KIND_LABEL[k]}</option>)}
              </select>
            </Field>
            <Field label="Folder">
              <select className="field" value={upload.folderId ?? ''} onChange={(e) => setUpload({ ...upload, folderId: e.target.value || null })}>
                <option value="">Unfiled</option>
                {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <p className="text-[0.8rem] text-ink-soft">Files are stored exactly as uploaded. PNG/WebP/SVG with transparency work best for stickers and frames.</p>
            {progress !== null && <ProgressBar value={progress} label="Uploading" />}
          </div>
        )}
      </Modal>

      <AssetPreview asset={preview} onClose={() => setPreview(null)} onEdit={(a) => { setPreview(null); setEditing(a) }} onDownload={downloadOriginal} />
      <AssetEditor asset={editing} folders={folders} onClose={() => setEditing(null)} />

      <Modal open={!!folderDialog} onClose={() => setFolderDialog(null)} title={folderDialog?.id ? 'Rename folder' : 'New folder'} size="sm"
        footer={<><Button variant="ghost" onClick={() => setFolderDialog(null)}>Cancel</Button><Button onClick={saveFolder} disabled={!folderDialog?.name.trim()}>Save</Button></>}>
        <form onSubmit={(e) => { e.preventDefault(); saveFolder() }}>
          <Field label="Folder name">
            <input className="field" value={folderDialog?.name ?? ''} onChange={(e) => folderDialog && setFolderDialog({ ...folderDialog, name: e.target.value })} placeholder="e.g. Christmas 2026" />
          </Field>
        </form>
      </Modal>
    </>
  )
}

function AssetPreview({ asset, onClose, onEdit, onDownload }: {
  asset: BrandAsset | null; onClose: () => void; onEdit: (a: BrandAsset) => void; onDownload: (a: BrandAsset) => void
}) {
  const media = useLiveQuery(() => (asset ? db.media.get(asset.mediaId) : undefined), [asset?.mediaId])
  return (
    <Modal open={!!asset} onClose={onClose} title={asset?.name ?? ''} size="lg"
      footer={asset && <>
        <Button variant="outline" icon={<Pencil className="size-4" />} onClick={() => onEdit(asset)}>Edit details</Button>
        <Button icon={<Download className="size-4" />} onClick={() => onDownload(asset)}>Download original</Button>
      </>}>
      {asset && (
        <div className="grid gap-5 md:grid-cols-[1.6fr_1fr]">
          <div className="checker grid place-items-center rounded-2xl p-4">
            <MediaImage id={asset.mediaId} variant="full" fit="contain" alt={asset.name} className="max-h-[55dvh] w-full" />
          </div>
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-2 text-[0.88rem]">
            <dt className="text-ink-soft">Type</dt><dd>{ASSET_KIND_LABEL[asset.kind]}{asset.builtIn && ' (original artwork)'}</dd>
            {media && <>
              <dt className="text-ink-soft">File</dt><dd className="break-all">{media.name}</dd>
              <dt className="text-ink-soft">Format</dt><dd>{media.type.replace('image/', '').toUpperCase()}</dd>
              {media.width && <><dt className="text-ink-soft">Size</dt><dd>{media.width} × {media.height} px</dd></>}
              <dt className="text-ink-soft">File size</dt><dd>{formatBytes(media.size)}</dd>
            </>}
            {asset.tags.length > 0 && <><dt className="text-ink-soft">Tags</dt><dd className="flex flex-wrap gap-1">{asset.tags.map((t) => <span key={t} className="rounded-full bg-petal px-2 text-[0.78rem]">{t}</span>)}</dd></>}
          </dl>
        </div>
      )}
    </Modal>
  )
}

function AssetEditor({ asset, folders, onClose }: { asset: BrandAsset | null; folders: { id: ID; name: string }[]; onClose: () => void }) {
  const [form, setForm] = useState<{ name: string; kind: AssetKind; folderId: ID | null; tags: string } | null>(null)
  const [lastId, setLastId] = useState<ID | null>(null)
  if (asset && asset.id !== lastId) {
    setLastId(asset.id)
    setForm({ name: asset.name, kind: asset.kind, folderId: asset.folderId, tags: asset.tags.join(', ') })
  }
  const toast = useToast()
  async function save() {
    if (!asset || !form?.name.trim()) return
    await db.assets.update(asset.id, {
      name: form.name.trim(), kind: form.kind, folderId: form.folderId,
      tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean), updatedAt: Date.now(),
    })
    toast('Asset updated')
    setLastId(null)
    onClose()
  }
  const close = () => { setLastId(null); onClose() }
  return (
    <Modal open={!!asset} onClose={close} title="Edit asset" size="sm"
      footer={<><Button variant="ghost" onClick={close}>Cancel</Button><Button onClick={save} disabled={!form?.name.trim()}>Save</Button></>}>
      {form && (
        <div className="space-y-4">
          <Field label="Name"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Type">
            <select className="field" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as AssetKind })}>
              {ASSET_KINDS.map((k) => <option key={k} value={k}>{ASSET_KIND_LABEL[k]}</option>)}
            </select>
          </Field>
          <Field label="Folder">
            <select className="field" value={form.folderId ?? ''} onChange={(e) => setForm({ ...form, folderId: e.target.value || null })}>
              <option value="">Unfiled</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </Field>
          <Field label="Tags" hint="Separate with commas"><input className="field" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="christmas, pink" /></Field>
        </div>
      )}
    </Modal>
  )
}
