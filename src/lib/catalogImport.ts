import { db, uid } from '../db/db'
import type { Product } from '../db/types'
import { addImage } from './media'

/**
 * Optional one-time import of the YUMORI CLAY website catalog snapshot
 * (public/catalog/website-catalog.json). Only runs when the owner clicks
 * Import. Products whose SKU already exists are skipped, so it never
 * overwrites edits made in the studio.
 */
interface CatalogProduct {
  sku: string
  name: string
  category: string
  shortDescription: string
  description: string
  price: number
  material: string
  size: string
  images: string[]
}

export async function fetchCatalog(): Promise<{ products: CatalogProduct[]; source: string }> {
  const res = await fetch('/catalog/website-catalog.json')
  if (!res.ok) throw new Error('The website catalog snapshot could not be loaded.')
  return res.json()
}

export async function importCatalog(onProgress?: (done: number, total: number) => void) {
  const { products } = await fetchCatalog()
  const result = { added: 0, skipped: 0, photoErrors: 0 }
  const categories = await db.categories.toArray()
  const catId = async (name: string) => {
    let c = categories.find((x) => x.name.toLowerCase() === name.toLowerCase())
    if (!c) {
      c = { id: uid(), name, order: categories.length }
      categories.push(c)
      await db.categories.add(c)
    }
    return c.id
  }
  for (let i = 0; i < products.length; i++) {
    const p = products[i]
    if (await db.products.where('sku').equals(p.sku).count()) {
      result.skipped++
    } else {
      const photos: Product['photos'] = []
      for (const url of p.images) {
        try {
          const res = await fetch(url)
          if (!res.ok) throw new Error()
          const blob = await res.blob()
          const mediaId = await addImage(new File([blob], url.split('/').pop()!, { type: blob.type }), { origin: 'import' })
          photos.push({ mediaId, view: photos.length === 0 ? 'main' : 'detail' })
        } catch {
          result.photoErrors++
        }
      }
      const now = Date.now()
      await db.products.add({
        id: uid(), name: p.name, sku: p.sku, categoryId: await catId(p.category),
        description: p.description, shortDescription: p.shortDescription, price: p.price,
        material: p.material, color: '', size: p.size, stock: null, status: 'available',
        archived: false, photos, notes: 'Imported from the YUMORI CLAY website catalog.',
        createdAt: now, updatedAt: now,
      })
      result.added++
    }
    onProgress?.(i + 1, products.length)
  }
  return result
}
