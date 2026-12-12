import Dexie, { type EntityTable } from 'dexie'
import type { CustomTemplate, Design, DesignVersion } from '../design/types'
import type { VideoProject } from '../video/types'
import type { Campaign, Caption, ContentPlan, HashtagGroup } from '../content/types'
import type { FollowerSnapshot, ImportBatch, PostResult } from '../analytics/types'
import type {
  AssetFolder, BrandAsset, BrandStyle, CustomFont, MediaRecord, Product, ProductCategory, SettingRow,
} from './types'

/**
 * IndexedDB database. To change the schema, ADD a new `this.version(n)` block
 * (never edit an old one) so existing data upgrades safely.
 * DATA_FORMAT is written into backups so restores can be migrated too.
 */
export const DATA_FORMAT = 5

export class StudioDB extends Dexie {
  media!: EntityTable<MediaRecord, 'id'>
  products!: EntityTable<Product, 'id'>
  categories!: EntityTable<ProductCategory, 'id'>
  assets!: EntityTable<BrandAsset, 'id'>
  folders!: EntityTable<AssetFolder, 'id'>
  brandStyles!: EntityTable<BrandStyle, 'id'>
  fonts!: EntityTable<CustomFont, 'id'>
  settings!: EntityTable<SettingRow, 'key'>
  designs!: EntityTable<Design, 'id'>
  designVersions!: EntityTable<DesignVersion, 'id'>
  customTemplates!: EntityTable<CustomTemplate, 'id'>
  videoProjects!: EntityTable<VideoProject, 'id'>
  captions!: EntityTable<Caption, 'id'>
  hashtagGroups!: EntityTable<HashtagGroup, 'id'>
  plans!: EntityTable<ContentPlan, 'id'>
  campaigns!: EntityTable<Campaign, 'id'>
  postResults!: EntityTable<PostResult, 'id'>
  followerSnapshots!: EntityTable<FollowerSnapshot, 'id'>
  importBatches!: EntityTable<ImportBatch, 'id'>

  constructor(name = 'yumori-studio') {
    super(name)
    this.version(1).stores({
      media: 'id, origin, createdAt',
      products: 'id, name, sku, categoryId, status, archived, createdAt, updatedAt',
      categories: 'id, order',
      assets: 'id, mediaId, kind, folderId, favorite, builtInKey, createdAt',
      folders: 'id, name',
      brandStyles: 'id, name',
      fonts: 'id, family, mediaId',
      settings: 'key',
    })
    // v2 (Phase 2): designs, version history, user templates; brand color roles.
    this.version(2).stores({
      designs: 'id, status, favorite, formatId, templateId, updatedAt, createdAt',
      designVersions: 'id, designId, savedAt',
      customTemplates: 'id, category, createdAt',
    }).upgrade(async (tx) => {
      const names: Record<string, string> = {
        background: 'cream', surface: 'paper', primary: 'cocoa', deep: 'cocoa deep', text: 'ink',
        accent: 'blush', accent2: 'lavender', highlight: 'butter', sky: 'soft blue', fresh: 'mint',
      }
      await tx.table('brandStyles').toCollection().modify((s: { colors: { id: string; name: string }[]; roles?: Record<string, string> }) => {
        if (s.roles) return
        s.roles = {}
        for (const [role, name] of Object.entries(names)) {
          const c = s.colors.find((x) => x.name.toLowerCase() === name)
          if (c) s.roles[role] = c.id
        }
      })
    })
    // v3 (Phase 4): video projects.
    this.version(3).stores({
      videoProjects: 'id, formatId, favorite, updatedAt, createdAt',
    })
    // v4 (Phase 5): captions, hashtag groups, content plans, campaigns.
    this.version(4).stores({
      captions: 'id, category, lang, favorite, productId, updatedAt',
      hashtagGroups: 'id, name',
      plans: 'id, date, status, type, designId, videoId, productId, campaignId, updatedAt',
      campaigns: 'id, start, end',
    })
    // v5 (Phase 6): analytics — manual entries and imported files kept apart by `source`.
    this.version(5).stores({
      postResults: 'id, source, postedOn, type, planId, externalId, importBatch',
      followerSnapshots: 'id, date, source',
      importBatches: 'id, importedAt',
    })
  }
}

export const db = new StudioDB()

/** Tables included in backups, in restore order. */
export const BACKUP_TABLES = [
  'media', 'categories', 'products', 'folders', 'assets', 'brandStyles', 'fonts', 'settings',
  'designs', 'designVersions', 'customTemplates', 'videoProjects',
  'captions', 'hashtagGroups', 'campaigns', 'plans',
  'postResults', 'followerSnapshots', 'importBatches',
] as const
/** Tables holding binary blobs besides `media` (thumbnails); backed up as files. */
export const THUMB_TABLES = ['designs', 'designVersions', 'customTemplates', 'videoProjects'] as const
export type BackupTable = (typeof BACKUP_TABLES)[number]

export const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`)
