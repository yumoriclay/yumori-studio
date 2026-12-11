import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, uid } from '../db/db'
import type { Product } from '../db/types'
import { exportBackup, inspectBackup, restoreBackup } from '../lib/backup'
import { suggestIdeas } from '../lib/ideas'
import { isMediaReferenced, releaseMedia } from '../lib/media'
import { deleteProduct, duplicateProduct, emptyProduct } from '../lib/products'
import { crc32, createZip, readZip } from '../lib/zip'

async function addMedia(text = 'pixels') {
  const id = uid()
  await db.media.add({ id, blob: new Blob([text], { type: 'image/png' }), thumb: new Blob(['t'], { type: 'image/webp' }), name: `${id}.png`, type: 'image/png', size: text.length, origin: 'upload', createdAt: Date.now() })
  return id
}

function product(patch: Partial<Product> = {}): Product {
  return { ...emptyProduct(), name: 'Onigiri Friend', sku: 'YMR-1', ...patch }
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('zip', () => {
  it('computes the standard CRC32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
  it('round-trips files including UTF-8 names', async () => {
    const zip = await createZip([{ name: 'a.txt', data: 'hello' }, { name: 'ゆもり/b.bin', data: new Blob([new Uint8Array([1, 2, 3])]) }])
    const entries = await readZip(zip)
    expect(await entries.get('a.txt')!.blob.text()).toBe('hello')
    expect([...new Uint8Array(await entries.get('ゆもり/b.bin')!.blob.arrayBuffer())]).toEqual([1, 2, 3])
  })
  it('rejects non-zip files', async () => {
    await expect(readZip(new Blob(['not a zip']))).rejects.toThrow()
  })
})

describe('media safety', () => {
  it('keeps photos that are still used by a duplicate product', async () => {
    const m = await addMedia()
    const p = product({ photos: [{ mediaId: m, view: 'main' }] })
    await db.products.add(p)
    const copy = await duplicateProduct(p)
    expect(copy.sku).toBe('YMR-1-COPY')
    await deleteProduct(p)
    expect(await db.media.get(m)).toBeDefined()
    await deleteProduct(copy)
    expect(await db.media.get(m)).toBeUndefined()
  })
  it('does not delete media referenced by a brand asset', async () => {
    const m = await addMedia()
    await db.assets.add({ id: uid(), mediaId: m, name: 'logo', kind: 'logo', folderId: null, favorite: false, tags: [], builtIn: false, createdAt: 0, updatedAt: 0 })
    expect(await isMediaReferenced(m)).toBe(true)
    expect(await releaseMedia([m])).toBe(0)
  })
})

describe('backup', () => {
  it('restores exactly what was exported, including original bytes', async () => {
    const m = await addMedia('ORIGINAL-BYTES')
    await db.products.add(product({ photos: [{ mediaId: m, view: 'main' }], price: 45000 }))
    await db.settings.put({ key: 'preferences', value: { ownerName: 'Yumi' } })
    const zip = await exportBackup()
    const { counts } = await inspectBackup(zip)
    expect(counts.products).toBe(1)
    expect(counts.media).toBe(1)

    await Promise.all(db.tables.map((t) => t.clear()))
    await db.products.add(product({ name: 'should be replaced' }))
    await restoreBackup(zip)

    const products = await db.products.toArray()
    expect(products).toHaveLength(1)
    expect(products[0].price).toBe(45000)
    const media = await db.media.get(m)
    expect(await media!.blob.text()).toBe('ORIGINAL-BYTES')
    expect(media!.thumb).toBeDefined()
    expect((await db.settings.get('preferences'))?.value).toEqual({ ownerName: 'Yumi' })
  })
})

describe('content ideas', () => {
  it('derives ideas from real products and never invents numbers', () => {
    const now = Date.now()
    const fresh = product({ id: 'a', name: 'Bee', createdAt: now - 1000 })
    const low = product({ id: 'b', name: 'Duck', stock: 2, createdAt: now - 90 * 86_400_000 })
    const ideas = suggestIdeas([fresh, low], 3, now)
    expect(ideas.find((i) => i.id === 'new-a')).toBeTruthy()
    expect(ideas.find((i) => i.id === 'low-b')?.why).toContain('Only 2 in stock')
    expect(ideas).toHaveLength(6)
  })
  it('ignores archived products', () => {
    const ideas = suggestIdeas([product({ id: 'x', archived: true })], 3)
    expect(ideas.every((i) => !i.productId)).toBe(true)
  })
})
