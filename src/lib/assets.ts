import { db, uid } from '../db/db'
import type { AssetKind, BrandAsset, ID } from '../db/types'
import { addImage, releaseMedia } from './media'

export async function uploadAssets(files: File[], kind: AssetKind, folderId: ID | null, onEach?: (done: number) => void) {
  const errors: string[] = []
  let added = 0
  for (let i = 0; i < files.length; i++) {
    try {
      const mediaId = await addImage(files[i])
      const now = Date.now()
      await db.assets.add({
        id: uid(), mediaId, name: files[i].name.replace(/\.[^.]+$/, ''), kind, folderId,
        favorite: false, tags: [], builtIn: false, createdAt: now, updatedAt: now,
      })
      added++
    } catch (e) {
      errors.push((e as Error).message)
    }
    onEach?.(i + 1)
  }
  return { added, errors }
}

/** Removes the asset record; the original file is deleted only if nothing else uses it. */
export async function deleteAsset(a: BrandAsset) {
  await db.transaction('rw', db.assets, db.brandStyles, async () => {
    await db.assets.delete(a.id)
    // Brand styles that pointed at this asset lose the reference, not the style.
    await db.brandStyles.filter((s) => s.logoAssetId === a.id).modify({ logoAssetId: null })
    await db.brandStyles.filter((s) => s.watermarkAssetId === a.id).modify({ watermarkAssetId: null })
  })
  await releaseMedia([a.mediaId])
}
