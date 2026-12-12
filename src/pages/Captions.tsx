import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarPlus, Copy, Heart, Link2, Pencil, Plus, RefreshCw, Save, Trash2, Wand2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Segmented, Select } from '../components/controls'
import { useConfirm, useToast } from '../components/feedback'
import { Menu } from '../components/Menu'
import { Button, Chip, EmptyState, Field, Modal, PageHeader, SearchInput } from '../components/ui'
import { db } from '../db/db'
import type { ID } from '../db/types'
import { usePreferences } from '../hooks/usePreferences'
import { formatDate, normalize } from '../lib/format'
import { ctaSuggestions, formatTags, generateCaption, generateHashtags, parseTags } from '../content/captionKit'
import { captionProduct, newCaption, newPlan, saveHashtagGroup, savePlan } from '../content/store'
import {
  CAPTION_CATEGORIES, CAPTION_LANGS, CAPTION_TONES, type Caption, type CaptionCategory, type CaptionLang, type CaptionTone, type HashtagGroup,
} from '../content/types'
import { CaptionTextarea, CopyButton, HashtagField, WorkPicker, fullCaption } from '../content/ui/shared'
import type { Design } from '../design/types'
import { planTypeForDesign } from '../content/ui/DesignDetails'

type Tab = 'write' | 'library' | 'groups'

export default function Captions() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'write'
  const setTab = (t: Tab) => setParams(t === 'write' ? {} : { tab: t }, { replace: true })
  const counts = useLiveQuery(async () => ({ captions: await db.captions.count(), groups: await db.hashtagGroups.count() }), [])

  return (
    <div>
      <PageHeader eyebrow="Caption Studio" title="Words for your little pieces" decor="heart"
        subtitle="Write captions in Bahasa Indonesia, English or both, add hashtags, and keep your favourites ready to reuse." />
      <div role="tablist" aria-label="Caption Studio" className="mb-6 inline-flex flex-wrap gap-1 rounded-full bg-paper p-1 shadow-soft ring-1 ring-cocoa/10">
        {([['write', 'Write'], ['library', `Library${counts ? ` (${counts.captions})` : ''}`], ['groups', `Hashtag groups${counts ? ` (${counts.groups})` : ''}`]] as [Tab, string][]).map(([id, label]) => (
          <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`rounded-full px-4 py-2 font-display text-[0.9rem] transition ${tab === id ? 'bg-cocoa text-white' : 'text-cocoa-deep hover:bg-petal'}`}>{label}</button>
        ))}
      </div>
      {tab === 'write' && <Writer key={(params.get('edit') ?? '') + (params.get('design') ?? '')} editId={params.get('edit')} designId={params.get('design')} />}
      {tab === 'library' && <Library onEdit={(id) => setParams({ edit: id })} />}
      {tab === 'groups' && <Groups />}
    </div>
  )
}

/* ───────────── Writer ───────────── */

function Writer({ editId, designId }: { editId: ID | null; designId: ID | null }) {
  const prefs = usePreferences()
  const toast = useToast()
  const confirm = useConfirm()
  const nav = useNavigate()
  const products = useLiveQuery(() => db.products.filter((p) => !p.archived).sortBy('name'), []) ?? []
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? []

  const [category, setCategory] = useState<CaptionCategory>('daily')
  const [lang, setLang] = useState<CaptionLang>('id')
  const [tone, setTone] = useState<CaptionTone>('friendly')
  const [productId, setProductId] = useState<string>('')
  const [withCta, setWithCta] = useState(true)
  const [variant, setVariant] = useState(0)
  const [text, setText] = useState('')
  const [hashtags, setHashtags] = useState('')
  const [title, setTitle] = useState('')
  const [editing, setEditing] = useState<Caption | null>(null)
  const [design, setDesign] = useState<Design | null>(null)
  const [pickDesign, setPickDesign] = useState(false)

  // Load a library caption or a design's caption to edit.
  useEffect(() => {
    let off = false
    void (async () => {
      if (editId) {
        const c = await db.captions.get(editId)
        if (!c || off) return
        setEditing(c); setCategory(c.category); setLang(c.lang); setTone(c.tone); setText(c.text); setHashtags(c.hashtags); setTitle(c.title); setProductId(c.productId ?? '')
      } else if (designId) {
        const d = await db.designs.get(designId)
        if (!d || off) return
        setDesign(d); setText(d.caption); setHashtags(d.hashtags); setTitle(d.name)
        if (d.product?.productId) setProductId(d.product.productId)
      }
    })()
    return () => { off = true }
  }, [editId, designId])

  const product = products.find((p) => p.id === productId)
  const cp = useMemo(() => captionProduct(product, prefs.currency, categories.find((c) => c.id === product?.categoryId)?.name), [product, prefs.currency, categories])

  const write = async (v = variant) => {
    if (text.trim() && !(await confirm({ title: 'Replace your caption?', message: 'The text in the editor will be replaced by a new version.', confirmLabel: 'Replace' }))) return
    setText(generateCaption({ category, lang, tone, product: cp, variant: v, cta: withCta }))
    if (!title) setTitle(`${CAPTION_CATEGORIES.find((c) => c.id === category)!.label}${product ? ` · ${product.name}` : ''}`)
  }
  const another = () => { const v = variant + 1; setVariant(v); void write(v) }
  const suggestTags = () => setHashtags(formatTags(parseTags(`${hashtags} ${generateHashtags({ category, tone, product: cp, variant }).join(' ')}`).slice(0, Math.max(5, parseTags(hashtags).length))))

  const save = async (asNew: boolean) => {
    if (!text.trim()) return
    const base = editing && !asNew ? editing : newCaption()
    const row: Caption = { ...base, title: title.trim() || 'Untitled caption', category, lang, tone, text, hashtags, productId: productId || null, updatedAt: Date.now() }
    await db.captions.put(row)
    setEditing(row)
    toast(editing && !asNew ? 'Caption updated' : 'Saved to your caption library')
  }

  const attach = async (d: Design) => {
    if ((d.caption.trim() || d.hashtags.trim()) && d.caption !== text && !(await confirm({
      title: `Replace the caption on "${d.name}"?`, message: 'This design already has a caption. It will be replaced with the one you wrote here.', confirmLabel: 'Replace',
    }))) return
    await db.designs.update(d.id, { caption: text, hashtags })
    setDesign({ ...d, caption: text, hashtags })
    toast(`Caption attached to "${d.name}"`)
  }

  const toPlanner = async () => {
    const plan = newPlan({
      title: title.trim() || product?.name || 'New post', status: 'draft', caption: text, hashtags, productId: productId || null,
      designId: design?.id ?? null, type: design ? planTypeForDesign(design) : 'feed',
    })
    await savePlan(plan)
    nav(`/planner?edit=${plan.id}`)
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[22rem_1fr]">
      <section className="card space-y-4 p-5" aria-label="Caption settings">
        <h2 className="eyebrow">1 · What is it about?</h2>
        <Select label="Caption type" value={category} options={CAPTION_CATEGORIES.map((c) => ({ id: c.id, label: c.label }))} onChange={setCategory} />
        <label className="block">
          <span className="mb-1 block text-[0.8rem] text-ink-soft">Product (optional)</span>
          <select className="field" aria-label="Product" value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">No product — general caption</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {product && <span className="mt-1 block text-[0.75rem] text-ink-soft">Details are copied into the caption; your Product Library stays unchanged.</span>}
        </label>
        <h2 className="eyebrow pt-1">2 · How should it sound?</h2>
        <Segmented label="Language" value={lang} options={CAPTION_LANGS.map((l) => ({ id: l.id, label: l.label }))} onChange={setLang} />
        <Segmented label="Tone" value={tone} options={CAPTION_TONES.map((t) => ({ id: t.id, label: t.label }))} onChange={setTone} />
        <label className="flex items-center gap-2 text-[0.88rem]"><input type="checkbox" className="size-4 accent-[#ab706d]" checked={withCta} onChange={(e) => setWithCta(e.target.checked)} />Include a call to action</label>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button icon={<Wand2 className="size-4" />} onClick={() => void write()}>Write caption</Button>
          <Button variant="outline" icon={<RefreshCw className="size-4" />} onClick={another} disabled={!text.trim()}>Another version</Button>
        </div>
        <p className="text-[0.75rem] leading-relaxed text-ink-soft">Captions come from YUMORI's built-in writing templates — no AI service or internet needed. Always read and adjust before posting.</p>
      </section>

      <section className="card space-y-4 p-5" aria-label="Caption editor">
        {design && (
          <p className="rounded-2xl bg-lavender-light px-3.5 py-2.5 text-[0.85rem] text-[#5d4f86]">
            Writing for the design <b>{design.name}</b>. <Link className="underline" to={`/studio/d/${design.id}`}>Open design</Link>
          </p>
        )}
        {editing && <p className="rounded-2xl bg-butter-light px-3.5 py-2.5 text-[0.85rem] text-[#7a6224]">Editing a saved caption from your library.</p>}
        <Field label="Caption name (for your library)">
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Mushroom keychain restock" />
        </Field>
        <CaptionTextarea value={text} onChange={setText} rows={12} />
        <div>
          <span className="mb-1.5 block text-[0.8rem] text-ink-soft">Call-to-action ideas — tap to add</span>
          <div className="flex flex-wrap gap-1.5">
            {ctaSuggestions(category, lang).map((c) => (
              <button key={c} type="button" onClick={() => setText((t) => `${t.trimEnd()}${t.trim() ? '\n\n' : ''}${c}`)}
                className="rounded-full bg-cream px-3 py-1.5 text-left text-[0.8rem] text-cocoa-deep ring-1 ring-cocoa/15 hover:bg-petal">+ {c}</button>
            ))}
          </div>
        </div>
        <HashtagField value={hashtags} onChange={setHashtags} onSuggest={suggestTags} />
        <div className="flex flex-wrap gap-2 border-t border-cocoa/10 pt-4">
          <CopyButton text={fullCaption(text, hashtags)} label="Copy caption + hashtags" size="md" />
          <Button variant="outline" icon={<Save className="size-4" />} disabled={!text.trim()} onClick={() => void save(false)}>{editing ? 'Save changes' : 'Save to library'}</Button>
          {editing && <Button variant="ghost" disabled={!text.trim()} onClick={() => void save(true)}>Save as new</Button>}
          {design
            ? <Button variant="outline" icon={<Link2 className="size-4" />} disabled={!text.trim()} onClick={() => void attach(design)}>Attach to “{design.name}”</Button>
            : <Button variant="outline" icon={<Link2 className="size-4" />} disabled={!text.trim()} onClick={() => setPickDesign(true)}>Attach to a design</Button>}
          <Button variant="outline" icon={<CalendarPlus className="size-4" />} disabled={!text.trim()} onClick={() => void toPlanner()}>Add to planner</Button>
        </div>
      </section>
      <WorkPicker open={pickDesign} onClose={() => setPickDesign(false)} kind="design" onPick={(d) => void attach(d as Design)} />
    </div>
  )
}

/* ───────────── Library ───────────── */

function Library({ onEdit }: { onEdit: (id: ID) => void }) {
  const captions = useLiveQuery(() => db.captions.orderBy('updatedAt').reverse().toArray(), [])
  const confirm = useConfirm()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<CaptionCategory | 'all'>('all')
  const [lang, setLang] = useState<CaptionLang | 'all'>('all')
  const [fav, setFav] = useState(false)
  if (!captions) return null
  const nq = normalize(q)
  const list = captions.filter((c) => (cat === 'all' || c.category === cat) && (lang === 'all' || c.lang === lang) && (!fav || c.favorite) &&
    (!nq || normalize(`${c.title} ${c.text} ${c.hashtags}`).includes(nq)))

  if (!captions.length) {
    return <EmptyState title="Your caption library is empty" decor="cloud" action={<Link to="/captions"><Button icon={<Plus className="size-4" />}>Write a caption</Button></Link>}>Captions you save appear here, ready to copy or reuse.</EmptyState>
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Search captions and hashtags…" className="w-full sm:w-72" />
        <select className="field w-auto" aria-label="Filter by caption type" value={cat} onChange={(e) => setCat(e.target.value as CaptionCategory | 'all')}>
          <option value="all">All types</option>
          {CAPTION_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <select className="field w-auto" aria-label="Filter by language" value={lang} onChange={(e) => setLang(e.target.value as CaptionLang | 'all')}>
          <option value="all">All languages</option>
          {CAPTION_LANGS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <Chip active={fav} onClick={() => setFav(!fav)}>♥ Favourites</Chip>
      </div>
      {list.length === 0 && <EmptyState title="No captions match" decor="cloud">Try another word or clear the filters.</EmptyState>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((c) => (
          <article key={c.id} className="card flex flex-col p-4">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-display text-[1rem] text-cocoa-deep">{c.title || 'Untitled caption'}</h3>
                <p className="text-[0.72rem] text-ink-soft">{CAPTION_CATEGORIES.find((x) => x.id === c.category)?.label} · {CAPTION_LANGS.find((x) => x.id === c.lang)?.label} · {CAPTION_TONES.find((x) => x.id === c.tone)?.label} · {formatDate(c.updatedAt)}</p>
              </div>
              <button type="button" aria-label={c.favorite ? 'Remove from favourites' : 'Add to favourites'} aria-pressed={c.favorite}
                onClick={() => db.captions.update(c.id, { favorite: !c.favorite })} className="grid size-9 place-items-center rounded-full hover:bg-petal">
                <Heart className={`size-4 ${c.favorite ? 'fill-rose text-rose' : 'text-cocoa'}`} />
              </button>
              <Menu items={[
                { label: 'Edit', icon: <Pencil className="size-4" />, onSelect: () => onEdit(c.id) },
                { label: 'Duplicate', icon: <Copy className="size-4" />, onSelect: async () => { const n = Date.now(); await db.captions.add({ ...c, id: newCaption().id, title: `${c.title} (copy)`, favorite: false, createdAt: n, updatedAt: n }); toast('Caption duplicated') } },
                { label: 'Delete', icon: <Trash2 className="size-4" />, danger: true, onSelect: async () => {
                  if (await confirm({ title: `Delete "${c.title || 'this caption'}"?`, message: 'Designs and plans that already use this text keep their own copy.', confirmLabel: 'Delete', danger: true })) { await db.captions.delete(c.id); toast('Caption deleted') }
                } },
              ]} />
            </div>
            <p className="mt-3 line-clamp-6 flex-1 whitespace-pre-line text-[0.87rem] leading-relaxed">{c.text}</p>
            {c.hashtags && <p className="mt-2 line-clamp-2 text-[0.8rem] text-[#5d7fa0]">{formatTags(parseTags(c.hashtags))}</p>}
            <div className="mt-3 flex gap-2"><CopyButton text={fullCaption(c.text, c.hashtags)} label="Copy" /></div>
          </article>
        ))}
      </div>
    </div>
  )
}

/* ───────────── Hashtag groups ───────────── */

function Groups() {
  const groups = useLiveQuery(() => db.hashtagGroups.orderBy('name').toArray(), [])
  const confirm = useConfirm()
  const toast = useToast()
  const [edit, setEdit] = useState<Partial<HashtagGroup> | null>(null)
  const [text, setText] = useState('')
  if (!groups) return null
  const open = (g?: HashtagGroup) => { setEdit(g ?? { name: '' }); setText(g ? formatTags(g.tags) : '') }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-[0.9rem] text-ink-soft">Save sets of hashtags you use often, then add a whole group to a caption in one tap.</p>
        <Button icon={<Plus className="size-4" />} onClick={() => open()}>New group</Button>
      </div>
      {groups.length === 0
        ? <EmptyState title="No hashtag groups yet" decor="star">For example “Brand” (#yumoriclay #yumori) or “Restock” (#restock #backinstock).</EmptyState>
        : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {groups.map((g) => (
              <article key={g.id} className="card p-4">
                <div className="flex items-center gap-2">
                  <h3 className="flex-1 truncate font-display text-cocoa-deep">{g.name}</h3>
                  <span className="text-[0.75rem] text-ink-soft">{g.tags.length} tags</span>
                  <Menu items={[
                    { label: 'Edit', icon: <Pencil className="size-4" />, onSelect: () => open(g) },
                    { label: 'Delete', icon: <Trash2 className="size-4" />, danger: true, onSelect: async () => {
                      if (await confirm({ title: `Delete the group "${g.name}"?`, message: 'Captions that already use these hashtags are not changed.', confirmLabel: 'Delete', danger: true })) { await db.hashtagGroups.delete(g.id); toast('Group deleted') }
                    } },
                  ]} />
                </div>
                <p className="mt-2 text-[0.85rem] text-[#5d7fa0]">{formatTags(g.tags)}</p>
                <div className="mt-3"><CopyButton text={formatTags(g.tags)} label="Copy hashtags" /></div>
              </article>
            ))}
          </div>
        )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit hashtag group' : 'New hashtag group'} size="sm"
        footer={<>
          <Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
          <Button disabled={!edit?.name?.trim() || !parseTags(text).length} onClick={async () => {
            await saveHashtagGroup({ id: edit!.id, name: edit!.name!.trim(), tags: parseTags(text) })
            setEdit(null)
            toast('Hashtag group saved')
          }}>Save group</Button>
        </>}>
        <div className="space-y-4">
          <Field label="Group name"><input className="field" value={edit?.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Brand" data-autofocus /></Field>
          <Field label="Hashtags" hint="Separate with spaces or commas; the # is optional.">
            <textarea className="field" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="#yumoriclay #clayart" />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
