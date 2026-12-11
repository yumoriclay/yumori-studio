import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { db, uid } from '../../db/db'
import type { ProductCategory } from '../../db/types'
import { useConfirm, useToast } from '../feedback'
import { Button, IconButton, Modal } from '../ui'

export function CategoryManager({ open, onClose }: { open: boolean; onClose: () => void }) {
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []) ?? []
  const counts = useLiveQuery(async () => {
    const m = new Map<string, number>()
    await db.products.each((p) => p.categoryId && m.set(p.categoryId, (m.get(p.categoryId) ?? 0) + 1))
    return m
  }, []) ?? new Map()
  const [name, setName] = useState('')
  const confirm = useConfirm()
  const toast = useToast()

  async function add() {
    const n = name.trim()
    if (!n) return
    if (categories.some((c) => c.name.toLowerCase() === n.toLowerCase())) { toast('That category already exists', 'info'); return }
    await db.categories.add({ id: uid(), name: n, order: categories.length })
    setName('')
  }

  async function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= categories.length) return
    const a = categories[i], b = categories[j]
    await db.transaction('rw', db.categories, async () => {
      await db.categories.update(a.id, { order: b.order })
      await db.categories.update(b.id, { order: a.order })
    })
  }

  async function remove(c: ProductCategory) {
    const n = counts.get(c.id) ?? 0
    const ok = await confirm({
      title: `Delete "${c.name}"?`,
      message: n ? `${n} product${n > 1 ? 's' : ''} will become uncategorized. The products themselves are kept.` : 'This category is not used by any product.',
      confirmLabel: 'Delete category', danger: true,
    })
    if (!ok) return
    await db.transaction('rw', db.categories, db.products, async () => {
      await db.products.where('categoryId').equals(c.id).modify({ categoryId: null })
      await db.categories.delete(c.id)
    })
  }

  return (
    <Modal open={open} onClose={onClose} title="Product categories" size="sm" footer={<Button onClick={onClose}>Done</Button>}>
      <ul className="space-y-1.5">
        {categories.map((c, i) => (
          <li key={c.id} className="flex items-center gap-1 rounded-2xl bg-cream px-2 py-1.5 ring-1 ring-cocoa/10">
            <input aria-label="Category name" defaultValue={c.name} className="min-w-0 flex-1 rounded-xl bg-transparent px-2 py-1.5 focus:bg-white focus:outline-none"
              onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.name) db.categories.update(c.id, { name: v }); else e.target.value = c.name }} />
            <span className="px-1 text-[0.75rem] text-ink-soft">{counts.get(c.id) ?? 0}</span>
            <IconButton label="Move up" onClick={() => move(i, -1)} disabled={i === 0} className="size-8"><ArrowUp className="size-4" /></IconButton>
            <IconButton label="Move down" onClick={() => move(i, 1)} disabled={i === categories.length - 1} className="size-8"><ArrowDown className="size-4" /></IconButton>
            <IconButton label="Delete category" onClick={() => remove(c)} className="size-8 text-danger"><Trash2 className="size-4" /></IconButton>
          </li>
        ))}
      </ul>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" />
        <Button type="submit" icon={<Plus className="size-4" />} disabled={!name.trim()}>Add</Button>
      </form>
    </Modal>
  )
}
