import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, Copy, FilePlus2, Heart, LayoutTemplate, Pencil, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Menu } from '../components/Menu'
import { useConfirm, useToast } from '../components/feedback'
import { Button, Chip, EmptyState, Field, Modal, PageHeader, SearchInput } from '../components/ui'
import { db } from '../db/db'
import type { ID } from '../db/types'
import { formatDate, normalize, relativeTime } from '../lib/format'
import { FormatPicker, type ResizeTarget } from '../design/editor/ResizeDialog'
import { FORMATS, formatLabel, getFormat } from '../design/formats'
import { activeBrandStyle, deleteCustomTemplate, deleteDesign, duplicateBuiltIn, duplicateDesign, getTemplatePrefs, toggleTemplateFavorite } from '../design/store'
import { startDesign } from '../design/start'
import { useBlobUrl, useTemplateThumb } from '../design/templateThumbs'
import { COLLECTIONS, TEMPLATES, TEMPLATE_CATEGORIES, type TemplateDef } from '../design/templates'
import type { CustomTemplate, Design, DesignStatus } from '../design/types'

type Tab = 'templates' | 'designs' | 'mine'
type DesignFilter = 'all' | DesignStatus | 'favorites'
const STATUS_LABEL: Record<DesignStatus, string> = { draft: 'Draft', ready: 'Ready', published: 'Published', archived: 'Archived' }
const STATUS_STYLE: Record<DesignStatus, string> = { draft: 'bg-cream text-ink-soft', ready: 'bg-mint text-[#41633a]', published: 'bg-sky text-[#3c5f7d]', archived: 'bg-lavender-light text-[#6f5fa6]' }
/** Formats every built-in template can produce (designed size first). */
const TEMPLATE_FORMATS = ['feed-portrait', 'feed-square', 'feed-landscape', 'story', 'reel-cover']

export default function DesignStudio() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'templates'
  const setTab = (t: Tab) => setParams((p) => { p.set('tab', t); return p }, { replace: true })
  const nav = useNavigate()
  const toast = useToast()
  const [blank, setBlank] = useState(false)
  const [busy, setBusy] = useState(false)

  async function start(o: Parameters<typeof startDesign>[0], mode: 'quick' | 'full' = 'full') {
    setBusy(true)
    try {
      const id = await startDesign(o)
      nav(`/studio/d/${id}${mode === 'quick' ? '?mode=quick' : ''}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not create the design', 'error')
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader eyebrow="Design Studio" title="Let's make something cute" decor="flower"
        subtitle="Start from a YUMORI template or a blank canvas. Everything saves automatically on this device."
        actions={<Button icon={<FilePlus2 className="size-4" />} onClick={() => setBlank(true)}>Blank design</Button>} />
      <div role="tablist" aria-label="Design Studio sections" className="mb-5 inline-flex max-w-full overflow-x-auto rounded-full bg-paper p-1 shadow-soft ring-1 ring-cocoa/10">
        {([['templates', 'Templates'], ['designs', 'My designs'], ['mine', 'My templates']] as [Tab, string][]).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`shrink-0 rounded-full px-4 py-2 font-display text-[0.9rem] transition ${tab === id ? 'bg-cocoa text-white shadow-stamp' : 'text-cocoa-deep hover:bg-petal/70'}`}>{label}</button>
        ))}
      </div>
      {tab === 'templates' && <TemplateGallery start={start} busy={busy} />}
      {tab === 'designs' && <MyDesigns onBlank={() => setBlank(true)} onTemplates={() => setTab('templates')} />}
      {tab === 'mine' && <MyTemplates start={start} onTemplates={() => setTab('templates')} />}
      <BlankDialog open={blank} onClose={() => setBlank(false)} busy={busy} initial={params.get('format')}
        onCreate={(t) => start({ formatId: t.formatId, width: t.width, height: t.height, name: `${getFormat(t.formatId)?.label ?? 'Custom'} design` })} />
    </>
  )
}

/* ───────────── Template gallery ───────────── */

function TemplateCard({ t, formatId, favorite, onOpen, onFavorite }: { t: TemplateDef; formatId: string; favorite: boolean; onOpen: () => void; onFavorite: () => void }) {
  const style = useLiveQuery(async () => (await activeBrandStyle()) ?? null, [])
  const url = useTemplateThumb(style === undefined ? null : t, formatId, style ?? undefined)
  const f = getFormat(formatId)!
  return (
    <div className="group relative">
      <button type="button" onClick={onOpen} className="block w-full overflow-hidden rounded-2xl bg-paper text-left shadow-soft ring-1 ring-cocoa/10 transition hover:-translate-y-0.5 hover:shadow-lift">
        <div className="bg-cream" style={{ aspectRatio: `${f.width}/${f.height}` }}>
          {url ? <img src={url} alt={`${t.name} template preview`} className="size-full object-cover" loading="lazy" /> : <div className="skeleton size-full" />}
        </div>
        <div className="px-3 py-2">
          <div className="truncate font-display text-[0.88rem] text-cocoa-deep">{t.name}</div>
          <div className="truncate text-[0.72rem] text-ink-soft">{t.category} · {COLLECTIONS.find((c) => c.id === t.collection)?.name}</div>
        </div>
      </button>
      <button type="button" onClick={onFavorite} aria-pressed={favorite} aria-label={favorite ? `Remove ${t.name} from favorites` : `Add ${t.name} to favorites`}
        className={`absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-paper/90 shadow-soft transition ${favorite ? 'text-rose' : 'text-cocoa/60 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
        <Heart className={`size-4 ${favorite ? 'fill-current' : ''}`} />
      </button>
    </div>
  )
}

function TemplateGallery({ start, busy }: { start: (o: Parameters<typeof startDesign>[0], mode?: 'quick' | 'full') => void; busy: boolean }) {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const cat = params.get('category') ?? 'all'
  const col = params.get('collection') ?? 'all'
  const fmtParam = params.get('format')
  const formatId = fmtParam && TEMPLATE_FORMATS.includes(fmtParam) ? fmtParam : 'feed-portrait'
  const set = (k: string, v: string) => setParams((p) => { if (v === 'all') p.delete(k); else p.set(k, v); return p }, { replace: true })
  const [favOnly, setFavOnly] = useState(false)
  const prefs = useLiveQuery(() => getTemplatePrefs(), []) ?? { favorites: [], uses: {} }
  const [open, setOpen] = useState<TemplateDef | null>(() => TEMPLATES.find((t) => t.id === params.get('template')) ?? null)
  const nq = normalize(q.trim())

  const list = useMemo(() => TEMPLATES.filter((t) =>
    (cat === 'all' || t.category === cat) && (col === 'all' || t.collection === col) && (!favOnly || prefs.favorites.includes(t.id)) &&
    (!nq || normalize(`${t.name} ${t.category} ${t.collection} ${t.tags?.join(' ') ?? ''}`).includes(nq))), [cat, col, favOnly, prefs.favorites, nq])
  const frequent = useMemo(() => Object.entries(prefs.uses).sort((a, b) => b[1] - a[1]).map(([id]) => TEMPLATES.find((t) => t.id === id)).filter(Boolean).slice(0, 4) as TemplateDef[], [prefs.uses])
  const filtered = cat !== 'all' || col !== 'all' || favOnly || !!nq

  const grid = formatId === 'feed-landscape' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
  const card = (t: TemplateDef) => <TemplateCard key={t.id} t={t} formatId={formatId} favorite={prefs.favorites.includes(t.id)} onOpen={() => setOpen(t)} onFavorite={() => toggleTemplateFavorite(t.id)} />

  return (
    <div className="space-y-5">
      <div className="card space-y-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <SearchInput value={q} onChange={setQ} placeholder="Search templates — try “restock” or “clouds”" className="flex-1" />
          <select aria-label="Format" className="field sm:w-60" value={formatId} onChange={(e) => set('format', e.target.value)}>
            {TEMPLATE_FORMATS.map((f) => <option key={f} value={f}>{formatLabel(f, 0, 0)}</option>)}
          </select>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <Chip active={cat === 'all'} onClick={() => set('category', 'all')}>All categories</Chip>
          {TEMPLATE_CATEGORIES.map((c) => <Chip key={c} active={cat === c} onClick={() => set('category', c)}>{c}</Chip>)}
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <Chip active={col === 'all'} onClick={() => set('collection', 'all')}>All collections</Chip>
          {COLLECTIONS.map((c) => <Chip key={c.id} active={col === c.id} onClick={() => set('collection', c.id)}>{c.name}</Chip>)}
          <Chip active={favOnly} onClick={() => setFavOnly((v) => !v)} count={prefs.favorites.length}><Heart className="size-3.5" />Favorites</Chip>
        </div>
        {!['feed-portrait', 'feed-square'].includes(formatId) && (
          <p className="text-[0.8rem] text-ink-soft">Templates are designed for feed posts; for {getFormat(formatId)?.label} they're smart-resized. Check the layout after opening.</p>
        )}
      </div>

      {!filtered && frequent.length > 0 && (
        <section><h2 className="eyebrow mb-2">Your most used</h2><div className={`grid gap-4 ${grid}`}>{frequent.map(card)}</div></section>
      )}
      {!filtered && COLLECTIONS.map((c) => {
        const items = TEMPLATES.filter((t) => t.collection === c.id)
        return (
          <section key={c.id}>
            <div className="mb-2 flex items-baseline gap-2"><h2 className="text-lg font-semibold">{c.name}</h2><span className="text-[0.8rem] text-ink-soft">{c.blurb} · {items.length}</span></div>
            <div className={`grid gap-4 ${grid}`}>{items.map(card)}</div>
          </section>
        )
      })}
      {filtered && (list.length
        ? <div className={`grid gap-4 ${grid}`}>{list.map(card)}</div>
        : <EmptyState title="No templates match" decor="cloud">Try another word or clear the filters.</EmptyState>)}

      <TemplatePreview t={open} onClose={() => setOpen(null)} formatId={formatId} busy={busy} favorite={!!open && prefs.favorites.includes(open.id)} start={start} />
    </div>
  )
}

function TemplatePreview({ t, onClose, formatId: initialFormat, busy, favorite, start }: {
  t: TemplateDef | null; onClose: () => void; formatId: string; busy: boolean; favorite: boolean
  start: (o: Parameters<typeof startDesign>[0], mode?: 'quick' | 'full') => void
}) {
  const [formatId, setFormatId] = useState(initialFormat)
  const [productId, setProductId] = useState<ID | ''>('')
  const style = useLiveQuery(async () => (await activeBrandStyle()) ?? null, [])
  const url = useTemplateThumb(t && style !== undefined ? t : null, formatId, style ?? undefined, 900)
  const products = useLiveQuery(() => db.products.filter((p) => !p.archived).toArray(), []) ?? []
  const toast = useToast()
  const f = getFormat(formatId)!
  if (!t) return null
  return (
    <Modal open={!!t} onClose={onClose} title={t.name} size="lg" footer={<>
      <Button variant="ghost" icon={<Copy className="size-4" />} onClick={async () => { await duplicateBuiltIn(t.id, formatId); toast('Copied to My templates — change it however you like') }}>Duplicate to My templates</Button>
      <Button variant="outline" icon={<Pencil className="size-4" />} loading={busy} onClick={() => start({ templateId: t.id, formatId, productId: productId || null }, 'full')}>Full editor</Button>
      <Button icon={<Wand2 className="size-4" />} loading={busy} onClick={() => start({ templateId: t.id, formatId, productId: productId || null }, 'quick')} data-autofocus>Quick design</Button>
    </>}>
      <div className="grid gap-5 sm:grid-cols-[1fr_16rem]">
        <div className="mx-auto w-full max-w-md overflow-hidden rounded-2xl bg-cream shadow-soft" style={{ aspectRatio: `${f.width}/${f.height}` }}>
          {url ? <img src={url} alt={`${t.name} preview`} className="size-full object-cover" /> : <div className="skeleton size-full" />}
        </div>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 text-[0.75rem]">
            <span className="rounded-full bg-petal px-2.5 py-1">{t.category}</span>
            <span className="rounded-full bg-lavender-light px-2.5 py-1">{COLLECTIONS.find((c) => c.id === t.collection)?.name}</span>
            <button type="button" onClick={() => toggleTemplateFavorite(t.id)} aria-pressed={favorite} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${favorite ? 'bg-rose text-white' : 'bg-cream ring-1 ring-cocoa/15'}`}>
              <Heart className={`size-3 ${favorite ? 'fill-current' : ''}`} />{favorite ? 'Favorite' : 'Add to favorites'}
            </button>
          </div>
          <Field label="Format">
            <select className="field" value={formatId} onChange={(e) => setFormatId(e.target.value)}>
              {TEMPLATE_FORMATS.map((id) => <option key={id} value={id}>{formatLabel(id, 0, 0)}{t.formats.includes(id) ? '' : ' (resized)'}</option>)}
            </select>
          </Field>
          <Field label="Fill with a product (optional)" hint="Name, price, description and photos are copied in. You can change anything afterwards.">
            <select className="field" value={productId} onChange={(e) => setProductId(e.target.value)}>
              <option value="">— Type my own text —</option>
              {products.sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <p className="text-[0.78rem] text-ink-soft"><b>Quick design</b> walks you through photo, text and export. <b>Full editor</b> gives you every tool. You can switch at any time.</p>
        </div>
      </div>
    </Modal>
  )
}

/* ───────────── My designs ───────────── */

function DesignCard({ d }: { d: Design }) {
  const url = useBlobUrl(d.thumb)
  const nav = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()
  const [rename, setRename] = useState<string | null>(null)
  const set = (patch: Partial<Design>) => db.designs.update(d.id, patch)
  return (
    <div className="group relative">
      <button type="button" onClick={() => nav(`/studio/d/${d.id}`)} className="block w-full overflow-hidden rounded-2xl bg-paper text-left shadow-soft ring-1 ring-cocoa/10 transition hover:-translate-y-0.5 hover:shadow-lift">
        <div className="grid place-items-center bg-cream" style={{ aspectRatio: '4/5' }}>
          {url ? <img src={url} alt="" className="max-h-full max-w-full object-contain" loading="lazy" /> : <Sparkles className="size-8 text-blush" />}
        </div>
        <div className="px-3 py-2">
          <div className="truncate font-display text-[0.88rem] text-cocoa-deep">{d.name}</div>
          <div className="flex items-center gap-1.5 text-[0.7rem] text-ink-soft">
            <span className={`rounded-full px-1.5 ${STATUS_STYLE[d.status]}`}>{STATUS_LABEL[d.status]}</span>
            <span className="truncate">{relativeTime(d.updatedAt)}</span>
          </div>
        </div>
      </button>
      <button type="button" onClick={() => set({ favorite: !d.favorite })} aria-pressed={d.favorite} aria-label={d.favorite ? 'Remove from favorites' : 'Add to favorites'}
        className={`absolute left-2 top-2 grid size-8 place-items-center rounded-full bg-paper/90 shadow-soft ${d.favorite ? 'text-rose' : 'text-cocoa/60 opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
        <Heart className={`size-4 ${d.favorite ? 'fill-current' : ''}`} />
      </button>
      <Menu className="absolute right-2 top-2 rounded-full bg-paper/90 shadow-soft" label={`Actions for ${d.name}`} items={[
        { label: 'Open', icon: <Pencil className="size-4" />, onSelect: () => nav(`/studio/d/${d.id}`) },
        { label: 'Rename', icon: <Pencil className="size-4" />, onSelect: () => setRename(d.name) },
        { label: 'Duplicate', icon: <Copy className="size-4" />, onSelect: async () => { await duplicateDesign(d); toast('Design duplicated') } },
        ...(['draft', 'ready', 'published'] as DesignStatus[]).filter((s) => s !== d.status).map((s) => ({ label: `Mark as ${STATUS_LABEL[s].toLowerCase()}`, onSelect: () => set({ status: s }) })),
        { label: d.status === 'archived' ? 'Unarchive' : 'Archive', icon: <Archive className="size-4" />, onSelect: () => set({ status: d.status === 'archived' ? 'draft' : 'archived' }) },
        { label: 'Delete…', icon: <Trash2 className="size-4" />, danger: true, onSelect: async () => {
          if (await confirm({ title: `Delete “${d.name}”?`, message: 'The design and its version history are removed from this device. Photos still used elsewhere (products, assets, other designs) are kept.', confirmLabel: 'Delete design', danger: true })) {
            await deleteDesign(d); toast('Design deleted')
          }
        } },
      ]} />
      <Modal open={rename !== null} onClose={() => setRename(null)} title="Rename design" size="sm" footer={<>
        <Button variant="ghost" onClick={() => setRename(null)}>Cancel</Button>
        <Button disabled={!rename?.trim()} onClick={async () => { await set({ name: rename!.trim() }); setRename(null) }}>Rename</Button>
      </>}>
        <input className="field" value={rename ?? ''} onChange={(e) => setRename(e.target.value)} data-autofocus aria-label="Design name"
          onKeyDown={async (e) => { if (e.key === 'Enter' && rename?.trim()) { await set({ name: rename.trim() }); setRename(null) } }} />
      </Modal>
    </div>
  )
}

function MyDesigns({ onBlank, onTemplates }: { onBlank: () => void; onTemplates: () => void }) {
  const designs = useLiveQuery(() => db.designs.orderBy('updatedAt').reverse().toArray(), [])
  const [filter, setFilter] = useState<DesignFilter>('all')
  const [q, setQ] = useState('')
  const nq = normalize(q.trim())
  const all = designs ?? []
  const count = (f: DesignFilter) => all.filter((d) => match(d, f)).length
  const list = all.filter((d) => match(d, filter) && (!nq || normalize(d.name).includes(nq)))
  if (designs === undefined) return <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton aspect-[4/5] rounded-2xl" />)}</div>
  if (!all.length) {
    return (
      <EmptyState title="No designs yet" decor="sparkle" action={<div className="flex flex-wrap justify-center gap-2"><Button icon={<LayoutTemplate className="size-4" />} onClick={onTemplates}>Browse templates</Button><Button variant="outline" onClick={onBlank}>Blank design</Button></div>}>
        Your designs appear here and save automatically as you work.
      </EmptyState>
    )
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(['all', 'draft', 'ready', 'published', 'favorites', 'archived'] as DesignFilter[]).map((f) => (
            <Chip key={f} active={filter === f} onClick={() => setFilter(f)} count={count(f)}>{f === 'all' ? 'All designs' : f === 'favorites' ? 'Favorites' : f === 'ready' ? 'Ready to publish' : STATUS_LABEL[f as DesignStatus] + (f === 'draft' ? 's' : '')}</Chip>
          ))}
        </div>
        <SearchInput value={q} onChange={setQ} placeholder="Search designs…" className="sm:ml-auto sm:w-64" />
      </div>
      {list.length
        ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{list.map((d) => <DesignCard key={d.id} d={d} />)}</div>
        : <EmptyState title="Nothing here" decor="cloud">No designs match this filter.</EmptyState>}
    </div>
  )
}

function match(d: Design, f: DesignFilter) {
  if (f === 'all') return d.status !== 'archived'
  if (f === 'favorites') return d.favorite && d.status !== 'archived'
  return d.status === f
}

/* ───────────── My templates ───────────── */

function CustomTemplateCard({ t, onUse }: { t: CustomTemplate; onUse: () => void }) {
  const url = useBlobUrl(t.thumb)
  const confirm = useConfirm()
  const toast = useToast()
  return (
    <div className="relative">
      <button type="button" onClick={onUse} className="block w-full overflow-hidden rounded-2xl bg-paper text-left shadow-soft ring-1 ring-cocoa/10 transition hover:-translate-y-0.5 hover:shadow-lift">
        <div className="grid place-items-center bg-cream" style={{ aspectRatio: '4/5' }}>{url ? <img src={url} alt="" className="max-h-full max-w-full object-contain" /> : <div className="skeleton size-full" />}</div>
        <div className="px-3 py-2">
          <div className="truncate font-display text-[0.88rem] text-cocoa-deep">{t.name}</div>
          <div className="truncate text-[0.7rem] text-ink-soft">{t.category} · {formatDate(t.createdAt)}</div>
        </div>
      </button>
      <Menu className="absolute right-2 top-2 rounded-full bg-paper/90 shadow-soft" label={`Actions for ${t.name}`} items={[
        { label: 'Use template', icon: <Sparkles className="size-4" />, onSelect: onUse },
        { label: 'Rename', icon: <Pencil className="size-4" />, onSelect: async () => { const n = window.prompt('Template name', t.name)?.trim(); if (n) await db.customTemplates.update(t.id, { name: n }) } },
        { label: 'Delete…', icon: <Trash2 className="size-4" />, danger: true, onSelect: async () => {
          if (await confirm({ title: `Delete “${t.name}”?`, message: 'Designs you already made from it are not affected.', confirmLabel: 'Delete template', danger: true })) { await deleteCustomTemplate(t); toast('Template deleted') }
        } },
      ]} />
    </div>
  )
}

function MyTemplates({ start, onTemplates }: { start: (o: Parameters<typeof startDesign>[0], mode?: 'quick' | 'full') => void; onTemplates: () => void }) {
  const list = useLiveQuery(() => db.customTemplates.orderBy('createdAt').reverse().toArray(), [])
  if (list === undefined) return null
  if (!list.length) {
    return (
      <EmptyState title="No templates of your own yet" decor="ribbon" action={<Button icon={<LayoutTemplate className="size-4" />} onClick={onTemplates}>Browse templates</Button>}>
        Duplicate a built-in template to change it freely, or open a design and choose “Save as my template”.
      </EmptyState>
    )
  }
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {list.map((t) => <CustomTemplateCard key={t.id} t={t} onUse={() => start({ templateId: t.id, formatId: t.formatId, width: t.width, height: t.height }, 'full')} />)}
    </div>
  )
}

/* ───────────── Blank design ───────────── */

function BlankDialog({ open, onClose, onCreate, busy, initial }: { open: boolean; onClose: () => void; onCreate: (t: ResizeTarget) => void; busy: boolean; initial: string | null }) {
  const f0 = (initial && getFormat(initial)) || FORMATS[0]
  const [t, setT] = useState<ResizeTarget>({ formatId: f0.id, width: f0.width, height: f0.height })
  return (
    <Modal open={open} onClose={onClose} title="New blank design" size="lg" footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} onClick={() => onCreate(t)} icon={<FilePlus2 className="size-4" />}>Create {t.width}×{t.height}</Button>
    </>}>
      <FormatPicker value={t} onChange={setT} />
      {getFormat(t.formatId)?.note && <p className="mt-3 text-[0.8rem] text-ink-soft">{getFormat(t.formatId)!.note}</p>}
    </Modal>
  )
}
