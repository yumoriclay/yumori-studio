import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArchiveRestore, Copy, Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Menu } from '../components/Menu'
import { CategoryManager } from '../components/products/CategoryManager'
import { ProductEditor } from '../components/products/ProductEditor'
import { useConfirm, useToast } from '../components/feedback'
import { Button, Chip, EmptyState, MediaImage, PageHeader, SearchInput } from '../components/ui'
import { db } from '../db/db'
import { PRODUCT_STATUSES, PRODUCT_STATUS_LABEL, type Product, type ProductStatus } from '../db/types'
import { usePreferences } from '../hooks/usePreferences'
import { formatPrice, normalize } from '../lib/format'
import { deleteProduct, duplicateProduct, isLowStock, mainPhoto } from '../lib/products'

type Sort = 'newest' | 'oldest' | 'name' | 'price-asc' | 'price-desc' | 'stock'
const SORT_LABEL: Record<Sort, string> = {
  newest: 'Newest first', oldest: 'Oldest first', name: 'Name A–Z', 'price-asc': 'Price: low to high', 'price-desc': 'Price: high to low', stock: 'Stock: lowest first',
}

const STATUS_TONE: Record<ProductStatus, string> = {
  available: 'bg-mint text-[#4d6b44]',
  made_to_order: 'bg-lavender text-[#5d4f86]',
  coming_soon: 'bg-butter text-[#7a6224]',
  sold_out: 'bg-blush text-cocoa-deep',
}

export default function Products() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const products = useLiveQuery(() => db.products.toArray(), [])
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []) ?? []
  const prefs = usePreferences()
  const toast = useToast()
  const confirm = useConfirm()

  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('all')
  const [status, setStatus] = useState<ProductStatus | 'all'>('all')
  const [lowOnly, setLowOnly] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [sort, setSort] = useState<Sort>('newest')
  const [catsOpen, setCatsOpen] = useState(false)

  const editId = params.get('edit')
  const creating = params.get('new') === '1'
  const editing = editId ? products?.find((p) => p.id === editId) ?? null : null
  const editorOpen = creating || !!editing
  const openEditor = (p?: Product) => setParams(p ? { edit: p.id } : { new: '1' })
  const closeEditor = () => setParams({}, { replace: true })

  const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories])

  const list = useMemo(() => {
    if (!products) return []
    const nq = normalize(q.trim())
    const r = products.filter((p) =>
      p.archived === showArchived &&
      (cat === 'all' || (cat === 'none' ? !p.categoryId : p.categoryId === cat)) &&
      (status === 'all' || p.status === status) &&
      (!lowOnly || isLowStock(p, prefs.lowStockThreshold)) &&
      (!nq || normalize([p.name, p.sku, p.material, p.color, p.shortDescription, catName.get(p.categoryId ?? '') ?? ''].join(' ')).includes(nq)))
    const by: Record<Sort, (a: Product, b: Product) => number> = {
      newest: (a, b) => b.createdAt - a.createdAt,
      oldest: (a, b) => a.createdAt - b.createdAt,
      name: (a, b) => a.name.localeCompare(b.name),
      'price-asc': (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
      'price-desc': (a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity),
      stock: (a, b) => (a.stock ?? Infinity) - (b.stock ?? Infinity),
    }
    return r.sort(by[sort])
  }, [products, q, cat, status, lowOnly, showArchived, sort, prefs.lowStockThreshold, catName])

  const archivedCount = products?.filter((p) => p.archived).length ?? 0
  const activeCount = (products?.length ?? 0) - archivedCount

  async function onDelete(p: Product) {
    const ok = await confirm({
      title: `Delete "${p.name}"?`,
      message: <>This permanently removes the product and its photos (photos still used elsewhere are kept). Consider <b>Archive</b> instead if you might need it again.</>,
      confirmLabel: 'Delete forever', danger: true,
    })
    if (!ok) return
    await deleteProduct(p)
    toast('Product deleted')
  }

  async function onArchive(p: Product) {
    await db.products.update(p.id, { archived: !p.archived, updatedAt: Date.now() })
    toast(p.archived ? 'Product restored from archive' : 'Product archived')
  }

  async function onDuplicate(p: Product) {
    const c = await duplicateProduct(p)
    toast(`Duplicated as "${c.name}"`)
  }

  const filtersActive = q || cat !== 'all' || status !== 'all' || lowOnly

  return (
    <>
      <PageHeader eyebrow="Product Library" title="Your little treasures" decor="star"
        subtitle="Every product, photo and detail in one place — ready to drop into designs and captions."
        actions={<>
          <Button variant="outline" icon={<Tags className="size-4" />} onClick={() => setCatsOpen(true)}>Categories</Button>
          <Button icon={<Plus className="size-4" />} onClick={() => openEditor()}>Add product</Button>
        </>} />

      {products && products.length === 0 ? (
        <EmptyState title="No products yet" decor="mushroom"
          action={<div className="flex flex-wrap justify-center gap-2">
            <Button icon={<Plus className="size-4" />} onClick={() => openEditor()}>Add your first product</Button>
            <Button variant="outline" onClick={() => navigate('/settings#import')}>Import from website catalog</Button>
          </div>}>
          Add products with their photos, price and details. You can also import the products already listed on the YUMORI CLAY website.
        </EmptyState>
      ) : (<>
        <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <SearchInput value={q} onChange={setQ} placeholder="Search name, SKU, material…" className="sm:max-w-sm sm:flex-1" />
          <div className="flex gap-2">
            <select aria-label="Filter by status" className="field h-10 w-auto rounded-full py-0" value={status} onChange={(e) => setStatus(e.target.value as ProductStatus | 'all')}>
              <option value="all">All statuses</option>
              {PRODUCT_STATUSES.map((s) => <option key={s} value={s}>{PRODUCT_STATUS_LABEL[s]}</option>)}
            </select>
            <select aria-label="Sort" className="field h-10 w-auto rounded-full py-0" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              {(Object.keys(SORT_LABEL) as Sort[]).map((s) => <option key={s} value={s}>{SORT_LABEL[s]}</option>)}
            </select>
          </div>
        </div>
        <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Chip active={cat === 'all'} onClick={() => setCat('all')}>All</Chip>
          {categories.map((c) => <Chip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</Chip>)}
          <Chip active={cat === 'none'} onClick={() => setCat('none')}>Uncategorized</Chip>
          <span className="mx-1 w-px shrink-0 self-stretch bg-cocoa/15" />
          <Chip active={lowOnly} onClick={() => setLowOnly((v) => !v)}>Low stock (≤{prefs.lowStockThreshold})</Chip>
          <Chip active={showArchived} onClick={() => setShowArchived((v) => !v)} count={archivedCount}>Archived</Chip>
        </div>

        <p className="mb-3 text-[0.85rem] text-ink-soft">
          {showArchived ? `${list.length} archived` : `${list.length} of ${activeCount} product${activeCount === 1 ? '' : 's'}`}
          {filtersActive && <button className="ml-2 text-cocoa underline-offset-2 hover:underline" onClick={() => { setQ(''); setCat('all'); setStatus('all'); setLowOnly(false) }}>Clear filters</button>}
        </p>

        {!products ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton aspect-[4/5] rounded-3xl" />)}
          </div>
        ) : list.length === 0 ? (
          <EmptyState title={showArchived ? 'Nothing archived' : 'No matching products'} decor="cloud">
            {showArchived ? 'Archived products appear here.' : 'Try another search or clear the filters.'}
          </EmptyState>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {list.map((p) => (
              <li key={p.id} className="card group relative overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lift">
                <button type="button" onClick={() => openEditor(p)} className="block w-full text-left">
                  <div className="relative">
                    <MediaImage id={mainPhoto(p)} alt={p.name} className="aspect-square w-full" />
                    {p.photos.length > 1 && <span className="absolute bottom-2 left-2 rounded-full bg-paper/90 px-2 py-0.5 text-[0.7rem] text-cocoa-deep">{p.photos.length} photos</span>}
                  </div>
                  <div className="p-3">
                    <p className="truncate text-[0.72rem] text-ink-soft">{catName.get(p.categoryId ?? '') ?? 'Uncategorized'}{p.sku && ` · ${p.sku}`}</p>
                    <h3 className="mt-0.5 line-clamp-2 min-h-[2.5em] font-display text-[0.98rem] font-medium leading-tight text-cocoa-deep">{p.name}</h3>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                      <span className="font-display font-semibold text-ink">{formatPrice(p.price, prefs.currency)}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[0.68rem] font-semibold ${STATUS_TONE[p.status]}`}>{PRODUCT_STATUS_LABEL[p.status]}</span>
                    </div>
                    {p.stock != null && (
                      <p className={`mt-1 text-[0.75rem] ${isLowStock(p, prefs.lowStockThreshold) ? 'font-semibold text-danger' : 'text-ink-soft'}`}>
                        {p.stock === 0 ? 'Out of stock' : `${p.stock} in stock`}
                      </p>
                    )}
                  </div>
                </button>
                <Menu className="absolute right-2 top-2" items={[
                  { label: 'Edit', icon: <Pencil className="size-4" />, onSelect: () => openEditor(p) },
                  { label: 'Duplicate', icon: <Copy className="size-4" />, onSelect: () => onDuplicate(p) },
                  { label: p.archived ? 'Restore from archive' : 'Archive', icon: p.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />, onSelect: () => onArchive(p) },
                  { label: 'Delete', icon: <Trash2 className="size-4" />, onSelect: () => onDelete(p), danger: true },
                ]} />
              </li>
            ))}
          </ul>
        )}
      </>)}

      <ProductEditor open={editorOpen} product={editing} onClose={closeEditor} onManageCategories={() => setCatsOpen(true)} />
      <CategoryManager open={catsOpen} onClose={() => setCatsOpen(false)} />
    </>
  )
}
