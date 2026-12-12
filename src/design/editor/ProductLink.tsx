import { useLiveQuery } from 'dexie-react-hooks'
import { Link2, RefreshCw, Unlink } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useToast } from '../../components/feedback'
import { Button, MediaImage, SearchInput } from '../../components/ui'
import { db } from '../../db/db'
import type { Product } from '../../db/types'
import { normalize } from '../../lib/format'
import { usePreferences } from '../../hooks/usePreferences'
import { fillFromProduct, productChanges, productValues } from '../store'
import type { TextBinding } from '../types'
import type { Editor } from './useDesignEditor'

const FIELD_LABEL: Record<TextBinding, string> = {
  'product.name': 'Name', 'product.price': 'Price', 'product.shortDescription': 'Short description', 'product.description': 'Description',
  'product.material': 'Material', 'product.size': 'Size', 'product.color': 'Color', 'product.category': 'Category',
}

/**
 * Links a design to a Product Library item. Values are COPIED into the design;
 * later product edits never change it unless the user presses "Update".
 */
export function ProductLink({ ed }: { ed: Editor }) {
  const d = ed.design!
  const prefs = usePreferences()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [choosing, setChoosing] = useState(!d.product)
  const products = useLiveQuery(() => db.products.filter((p) => !p.archived).toArray(), []) ?? []
  const linked = useLiveQuery(() => (d.product ? db.products.get(d.product.productId) : undefined), [d.product?.productId])
  const changes = useLiveQuery(async () => (linked ? productChanges(d, await productValues(linked, prefs.currency)) : []), [linked, d.product, prefs.currency]) ?? []
  const nq = normalize(q.trim())
  const list = useMemo(() => products.filter((p) => !nq || normalize(`${p.name} ${p.sku}`).includes(nq)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 40), [products, nq])
  const bound = d.pages.some((p) => p.elements.some((e) => (e.type === 'text' && e.binding) || (e.type === 'image' && e.slot)))

  async function use(p: Product, force = false) {
    const values = await productValues(p, prefs.currency)
    const { pages, snapshot } = fillFromProduct(d.pages, p, values, { force })
    ed.updateDoc((doc) => ({ ...doc, pages }))
    ed.setMeta({ product: snapshot })
    setChoosing(false)
    toast(bound ? `Filled with “${p.name}”` : `Linked to “${p.name}” — add product text from the Text tab`)
  }

  return (
    <div className="space-y-3">
      {d.product && !choosing && (
        <div className="rounded-2xl bg-cream p-3 ring-1 ring-cocoa/10">
          {linked ? (
            <div className="flex items-center gap-3">
              <MediaImage id={linked.photos[0]?.mediaId} className="size-12 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-[0.9rem] text-cocoa-deep">{linked.name}</div>
                <div className="text-[0.72rem] text-ink-soft">Linked product</div>
              </div>
            </div>
          ) : <p className="text-[0.8rem] text-ink-soft">The linked product was deleted. The design keeps its own copy of the text.</p>}
          {changes.length > 0 && (
            <div className="mt-3 rounded-xl bg-butter-light p-2.5 text-[0.78rem] text-[#6b5520]">
              <p className="font-semibold">The product changed since this design was made:</p>
              <ul className="mt-1 space-y-0.5">
                {changes.map((c) => <li key={c.binding}>{FIELD_LABEL[c.binding]}: <s>{c.saved || '—'}</s> → <b>{c.current || '—'}</b></li>)}
              </ul>
              <p className="mt-1">Your design keeps the old text until you choose to update it.</p>
              <Button size="sm" variant="outline" className="mt-2" icon={<RefreshCw className="size-3.5" />} onClick={() => linked && use(linked, true)}>Update design text</Button>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Button size="sm" variant="soft" icon={<Link2 className="size-3.5" />} onClick={() => setChoosing(true)}>Choose another</Button>
            {linked && changes.length === 0 && <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} onClick={() => use(linked, true)} title="Re-fill text, replacing your edits">Refill</Button>}
            <Button size="sm" variant="ghost" icon={<Unlink className="size-3.5" />} onClick={() => ed.setMeta({ product: null })}>Unlink</Button>
          </div>
        </div>
      )}
      {(choosing || !d.product) && (
        <>
          <SearchInput value={q} onChange={setQ} placeholder="Search products…" />
          {list.length === 0 && <p className="py-4 text-center text-[0.82rem] text-ink-soft">No products yet — add them in the Product Library, or just type your text on the canvas.</p>}
          <ul className="space-y-1.5">
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => use(p)} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left ring-1 ring-cocoa/10 transition hover:bg-petal/60">
                  <MediaImage id={p.photos[0]?.mediaId} className="size-11 shrink-0 rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-[0.88rem] text-cocoa-deep">{p.name}</span>
                    <span className="block truncate text-[0.72rem] text-ink-soft">{p.photos.length} photo{p.photos.length === 1 ? '' : 's'}{p.sku ? ` · ${p.sku}` : ''}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {d.product && <Button size="sm" variant="ghost" onClick={() => setChoosing(false)}>Cancel</Button>}
          <p className="text-[0.72rem] text-ink-soft">Product details are copied into the design. Editing text here never changes your Product Library, and later product changes never change saved designs unless you choose “Update”.</p>
        </>
      )}
    </div>
  )
}
