import Dexie, { type EntityTable } from 'dexie'
import type {
  AssetFolder, BrandAsset, BrandStyle, CustomFont, MediaRecord, Product, ProductCategory, SettingRow,
} from './types'

/**
 * IndexedDB database. To change the schema, ADD a new `this.version(n)` block
 * (never edit an old one) so existing data upgrades safely.
 * DATA_FORMAT is written into backups so restores can be migrated too.
 */
export const DATA_FORMAT = 1

export class StudioDB extends Dexie {
  media!: EntityTable<MediaRecord, 'id'>
  products!: EntityTable<Product, 'id'>
  categories!: EntityTable<ProductCategory, 'id'>
  assets!: EntityTable<BrandAsset, 'id'>
  folders!: EntityTable<AssetFolder, 'id'>
  brandStyles!: EntityTable<BrandStyle, 'id'>
  fonts!: EntityTable<CustomFont, 'id'>
  settings!: EntityTable<SettingRow, 'key'>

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
  }
}

export const db = new StudioDB()

/** Tables included in backups, in restore order. */
export const BACKUP_TABLES = [
  'media', 'categories', 'products', 'folders', 'assets', 'brandStyles', 'fonts', 'settings',
] as const
export type BackupTable = (typeof BACKUP_TABLES)[number]

export const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`)
