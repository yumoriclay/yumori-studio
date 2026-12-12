import { unlinkProduct } from '../content/store'
import { db, uid } from '../db/db'
import type { ID, Product } from '../db/types'
import { releaseMedia } from './media'

export function emptyProduct(): Product {
  const now = Date.now()
  return {
    id: uid(), name: '', sku: '', categoryId: null, description: '', shortDescription: '',
    price: null, material: '', color: '', size: '', stock: null, status: 'available',
    archived: false, photos: [], notes: '', createdAt: now, updatedAt: now,
  }
}

/** Suggests a unique SKU like "YMR-0007". */
export async function nextSku(): Promise<string> {
  const skus = new Set((await db.products.toArray()).map((p) => p.sku.toUpperCase()))
  let n = skus.size + 1
  while (skus.has(`YMR-${String(n).padStart(4, '0')}`)) n++
  return `YMR-${String(n).padStart(4, '0')}`
}

export async function saveProduct(p: Product, removedMediaIds: ID[] = []) {
  await db.products.put({ ...p, name: p.name.trim(), sku: p.sku.trim(), updatedAt: Date.now() })
  if (removedMediaIds.length) await releaseMedia(removedMediaIds)
}

/** Copies the record. Photos are shared (stored once), not duplicated. */
export async function duplicateProduct(p: Product): Promise<Product> {
  const now = Date.now()
  const sku = p.sku ? `${p.sku}-COPY` : await nextSku()
  const copy: Product = { ...p, id: uid(), name: `${p.name} (copy)`, sku, photos: p.photos.map((x) => ({ ...x })), createdAt: now, updatedAt: now }
  await db.products.add(copy)
  return copy
}

export async function deleteProduct(p: Product) {
  await db.products.delete(p.id)
  await unlinkProduct(p.id)
  await releaseMedia(p.photos.map((x) => x.mediaId))
}

export function isLowStock(p: Product, threshold: number) {
  return p.stock != null && p.stock <= threshold && !p.archived
}

export function mainPhoto(p: Product): ID | null {
  return (p.photos.find((x) => x.view === 'main') ?? p.photos[0])?.mediaId ?? null
}
