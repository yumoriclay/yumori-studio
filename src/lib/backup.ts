import { BACKUP_TABLES, DATA_FORMAT, THUMB_TABLES, db } from '../db/db'
import type { MediaRecord } from '../db/types'
import { createZip, readZip, type ZipInput } from './zip'

/**
 * Backup = a ZIP containing `backup.json` (all records, without binaries)
 * and `media/<id>` + `media/<id>.thumb` for every stored file. Original
 * files go into the archive byte-for-byte.
 */
interface BackupManifest {
  app: 'yumori-studio'
  format: number
  exportedAt: string
  tables: Record<string, unknown[]>
}

/** Settings that belong to this device and never travel in a backup (the login). */
export const DEVICE_ONLY_SETTINGS = ['auth']

export type Progress = (label: string, done: number, total: number) => void

export async function exportBackup(onProgress?: Progress, signal?: AbortSignal): Promise<Blob> {
  const tables: Record<string, unknown[]> = {}
  const files: ZipInput[] = []
  for (const t of BACKUP_TABLES) {
    if (t === 'media') continue
    const rows = await db.table(t).toArray()
    if ((THUMB_TABLES as readonly string[]).includes(t)) {
      tables[t] = rows.map((r: { id: string; thumb?: Blob }) => {
        const { thumb, ...rest } = r
        if (thumb) files.push({ name: `thumbs/${t}/${r.id}`, data: thumb })
        return { ...rest, hasThumb: !!thumb }
      })
    } else tables[t] = t === 'settings' ? rows.filter((r: { key: string }) => !DEVICE_ONLY_SETTINGS.includes(r.key)) : rows
  }
  const mediaMeta: Omit<MediaRecord, 'blob' | 'thumb'>[] = []
  await db.media.each((m) => {
    const { blob, thumb, ...meta } = m
    mediaMeta.push({ ...meta, hasThumb: !!thumb } as never)
    files.push({ name: `media/${m.id}`, data: blob })
    if (thumb) files.push({ name: `media/${m.id}.thumb`, data: thumb })
  })
  tables.media = mediaMeta
  const manifest: BackupManifest = { app: 'yumori-studio', format: DATA_FORMAT, exportedAt: new Date().toISOString(), tables }
  files.unshift({ name: 'backup.json', data: JSON.stringify(manifest) })
  return createZip(files, (d, t) => onProgress?.('Packing files', d, t), signal)
}

export async function inspectBackup(file: Blob): Promise<{ manifest: BackupManifest; counts: Record<string, number> }> {
  const entries = await readZip(file)
  const json = entries.get('backup.json')
  if (!json) throw new Error('This ZIP is not a YUMORI STUDIO backup (backup.json missing).')
  const manifest = JSON.parse(await json.blob.text()) as BackupManifest
  if (manifest.app !== 'yumori-studio') throw new Error('This backup was not made by YUMORI STUDIO.')
  if (manifest.format > DATA_FORMAT) {
    throw new Error('This backup was made by a newer version of YUMORI STUDIO. Please update the app first.')
  }
  const counts = Object.fromEntries(Object.entries(manifest.tables).map(([k, v]) => [k, v.length]))
  return { manifest, counts }
}

/** Replaces ALL current data with the backup. Runs in one transaction: all or nothing. */
export async function restoreBackup(file: Blob, onProgress?: Progress): Promise<void> {
  const entries = await readZip(file)
  const { manifest } = await inspectBackup(file)
  // Future: migrate older `manifest.format` versions here before writing.

  // Read binaries first (outside the transaction: IndexedDB transactions
  // auto-commit while awaiting non-IDB work).
  const metas = (manifest.tables.media ?? []) as (Omit<MediaRecord, 'blob' | 'thumb'> & { hasThumb?: boolean })[]
  const media: MediaRecord[] = []
  for (let i = 0; i < metas.length; i++) {
    const { hasThumb, ...meta } = metas[i]
    const blobEntry = entries.get(`media/${meta.id}`)
    if (!blobEntry) throw new Error(`Backup is incomplete: file for "${meta.name}" is missing.`)
    // Copy into memory-independent Blobs with the right MIME type.
    const blob = new Blob([await blobEntry.blob.arrayBuffer()], { type: meta.type })
    const thumbEntry = hasThumb ? entries.get(`media/${meta.id}.thumb`) : undefined
    const thumb = thumbEntry ? new Blob([await thumbEntry.blob.arrayBuffer()], { type: 'image/webp' }) : undefined
    media.push({ ...meta, blob, thumb })
    onProgress?.('Reading files', i + 1, metas.length)
  }

  // Thumbnails of designs/versions/templates.
  const thumbRows = new Map<string, unknown[]>()
  for (const t of THUMB_TABLES) {
    const rows = (manifest.tables[t] ?? []) as { id: string; hasThumb?: boolean }[]
    const out: unknown[] = []
    for (const { hasThumb, ...r } of rows) {
      const e = hasThumb ? entries.get(`thumbs/${t}/${r.id}`) : undefined
      out.push(e ? { ...r, thumb: new Blob([await e.blob.arrayBuffer()], { type: 'image/webp' }) } : r)
    }
    thumbRows.set(t, out)
  }

  await db.transaction('rw', BACKUP_TABLES.map((t) => db.table(t)), async () => {
    // This device's login stays as it is, whatever the backup holds.
    const keep = await db.settings.bulkGet(DEVICE_ONLY_SETTINGS)
    for (const t of BACKUP_TABLES) await db.table(t).clear()
    await db.media.bulkAdd(media)
    for (const t of BACKUP_TABLES) {
      if (t === 'media') continue
      let rows = thumbRows.get(t) ?? manifest.tables[t]
      if (t === 'settings') rows = rows?.filter((r) => !DEVICE_ONLY_SETTINGS.includes((r as { key: string }).key))
      if (rows?.length) await db.table(t).bulkAdd(rows)
    }
    for (const k of keep) if (k) await db.settings.put(k)
  })
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function backupFileName(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `yumori-studio-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.zip`
}
