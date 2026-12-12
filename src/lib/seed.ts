import { DECOR, DECOR_IDS, decorSvg } from '../brand/decor'
import { DEFAULT_ROLE_NAMES } from '../design/brand'
import { db, uid } from '../db/db'
import { DEFAULT_PREFERENCES, type AssetKind, type BrandStyle, type ID, type Preferences } from '../db/types'
import { addImage } from './media'

/**
 * Original YUMORI CLAY artwork shipped with the app (copied from the website's
 * /public folder). Seeded into the Brand Asset Library on first launch and
 * restorable from Settings if deleted.
 */
const BUILTIN_FILES: { key: string; url: string; name: string; kind: AssetKind; tags: string[] }[] = [
  { key: 'logo-circle', url: '/brand/logo-circle.webp', name: 'YUMORI CLAY Logo (circle, transparent)', kind: 'logo', tags: ['logo', 'primary'] },
  { key: 'logo-original', url: '/brand/logo-original.webp', name: 'YUMORI CLAY Logo (original, cream)', kind: 'logo', tags: ['logo'] },
  { key: 'wordmark', url: '/brand/wordmark.webp', name: 'YUMORI Wordmark', kind: 'logo', tags: ['logo', 'wordmark'] },
  { key: 'wordmark-watermark', url: '/brand/wordmark.webp', name: 'Wordmark Watermark', kind: 'watermark', tags: ['watermark'] },
  { key: 'logo-watermark', url: '/brand/logo-circle.webp', name: 'Circle Logo Watermark', kind: 'watermark', tags: ['watermark'] },
  { key: 'mascot', url: '/brand/mascot.webp', name: 'Yumori Mascot (peeking)', kind: 'mascot', tags: ['mascot', 'yumori'] },
  { key: 'mascot-original', url: '/brand/mascot-original.webp', name: 'Yumori Mascot (original, cream)', kind: 'mascot', tags: ['mascot'] },
  { key: 'char-mushroom', url: '/characters/yumori-mushroom.webp', name: 'Yumori in Mushroom', kind: 'mascot', tags: ['yumori family'] },
  { key: 'char-teacup', url: '/characters/yumori-teacup.webp', name: 'Yumori in Teacup', kind: 'mascot', tags: ['yumori family'] },
  { key: 'char-strawberry', url: '/characters/yumori-strawberry.webp', name: 'Yumori in Strawberry', kind: 'mascot', tags: ['yumori family'] },
  { key: 'char-sleepy', url: '/characters/sleepy-yumori.webp', name: 'Sleepy Yumori', kind: 'mascot', tags: ['yumori family'] },
  { key: 'char-cape', url: '/characters/yumori-cape.webp', name: 'Yumori with Cape', kind: 'mascot', tags: ['yumori family'] },
]

const DEFAULT_CATEGORIES = ['Yumori Collection', 'Phone Charm', 'Keychain', 'Pin & Magnets', 'Miniature & Decor', 'Custom Creations']

export function defaultBrandStyle(logoAssetId: ID | null, watermarkAssetId: ID | null): BrandStyle {
  const now = Date.now()
  const c = (name: string, hex: string) => ({ id: uid(), name, hex })
  const colors = [
      c('Cream', '#fdf2ea'), c('Paper', '#fffaf6'), c('Cocoa', '#ab706d'), c('Cocoa Deep', '#8a5654'),
      c('Ink', '#5b3a39'), c('Blush', '#f8bbb9'), c('Petal', '#fde3e0'), c('Lavender', '#d9d0f0'),
      c('Soft Blue', '#cfe3f3'), c('Butter', '#fbe7a1'), c('Peach', '#f8cdb3'), c('Mint', '#d3e6cc'),
  ]
  const roles = Object.fromEntries(Object.entries(DEFAULT_ROLE_NAMES).map(([role, name]) => [role, colors.find((x) => x.name === name)!.id]))
  return {
    id: uid(),
    name: 'YUMORI CLAY · Classic',
    colors,
    roles,
    fonts: { heading: 'Fredoka Variable', body: 'Nunito Variable', accent: 'Caveat Variable' },
    logoAssetId, watermarkAssetId, createdAt: now, updatedAt: now,
  }
}

/** Adds any built-in asset whose key is missing. Safe to call repeatedly. */
export async function ensureBuiltInAssets(): Promise<number> {
  let added = 0
  const urlMedia = new Map<string, ID>()
  for (const f of BUILTIN_FILES) {
    if (await db.assets.where('builtInKey').equals(f.key).count()) continue
    let mediaId = urlMedia.get(f.url)
    if (!mediaId) {
      const res = await fetch(f.url)
      if (!res.ok) throw new Error(`Could not load built-in artwork ${f.url}`)
      const blob = await res.blob()
      mediaId = await addImage(new File([blob], f.url.split('/').pop()!, { type: blob.type || 'image/webp' }), { origin: 'builtin' })
      urlMedia.set(f.url, mediaId)
    }
    await db.assets.add(builtInAsset(f.key, mediaId, f.name, f.kind, f.tags))
    added++
  }
  for (const id of DECOR_IDS) {
    const key = `decor-${id}`
    if (await db.assets.where('builtInKey').equals(key).count()) continue
    const d = DECOR[id]
    const file = new File([decorSvg(id)], `${id}.svg`, { type: 'image/svg+xml' })
    const mediaId = await addImage(file, { origin: 'builtin' })
    await db.assets.add(builtInAsset(key, mediaId, d.name, d.kind, ['decor']))
    added++
  }
  return added
}

function builtInAsset(key: string, mediaId: ID, name: string, kind: AssetKind, tags: string[]) {
  const now = Date.now()
  return { id: uid(), mediaId, name, kind, folderId: null, favorite: false, tags, builtIn: true, builtInKey: key, createdAt: now, updatedAt: now }
}

let seeding: Promise<void> | null = null

/** First-launch setup. Idempotent and guarded against double calls. */
export function seedIfNeeded(): Promise<void> {
  seeding ??= (async () => {
    const done = await db.settings.get('seeded')
    if (done?.value) return
    await ensureBuiltInAssets()
    if ((await db.categories.count()) === 0) {
      await db.categories.bulkAdd(DEFAULT_CATEGORIES.map((name, order) => ({ id: uid(), name, order })))
    }
    let prefs = (await db.settings.get('preferences'))?.value as Preferences | undefined
    if ((await db.brandStyles.count()) === 0) {
      const logo = await db.assets.where('builtInKey').equals('logo-circle').first()
      const wm = await db.assets.where('builtInKey').equals('wordmark-watermark').first()
      const style = defaultBrandStyle(logo?.id ?? null, wm?.id ?? null)
      await db.brandStyles.add(style)
      prefs = { ...DEFAULT_PREFERENCES, ...prefs, activeBrandStyleId: style.id }
    }
    await db.settings.put({ key: 'preferences', value: { ...DEFAULT_PREFERENCES, ...prefs } })
    await db.settings.put({ key: 'seeded', value: true })
  })().catch((e) => { seeding = null; throw e })
  return seeding
}
