import { db, uid } from '../db/db'
import type { ID } from '../db/types'
import { guessMapping, parseCount, parseDate, parseType, type ImportField } from './metrics'
import type { FollowerSnapshot, PostMetric, PostResult } from './types'

export function newPostResult(patch: Partial<PostResult> = {}): PostResult {
  const now = Date.now()
  return {
    id: uid(), source: 'manual', title: '', type: 'feed', postedOn: '', planId: null, metrics: {}, permalink: '',
    externalId: null, importBatch: null, notes: '', createdAt: now, updatedAt: now, ...patch,
  }
}

export function newFollowerSnapshot(patch: Partial<FollowerSnapshot> = {}): FollowerSnapshot {
  return { id: uid(), date: '', followers: 0, source: 'manual', notes: '', createdAt: Date.now(), ...patch }
}

export interface ImportPreview {
  headers: string[]
  mapping: (ImportField | null)[]
  rows: string[][]
}

export function previewImport(table: string[][]): ImportPreview {
  const [headers = [], ...rows] = table
  return { headers, mapping: guessMapping(headers), rows }
}

export interface ImportOutcome { added: number; duplicates: number; skipped: number; batchId: ID | null }

/** Adds rows from an exported insights file as `source: 'import'`; never touches manual entries. */
export async function importPostRows(p: ImportPreview, fileName: string): Promise<ImportOutcome> {
  const col = (f: ImportField) => p.mapping.indexOf(f)
  const dateCol = col('date')
  if (dateCol < 0) throw new Error('Choose which column holds the post date.')
  const existing = new Set((await db.postResults.where('source').equals('import').toArray()).map((r) => r.externalId).filter(Boolean))
  const batchId = uid()
  const rows: PostResult[] = []
  let duplicates = 0, skipped = 0
  for (const r of p.rows) {
    const postedOn = parseDate(r[dateCol] ?? '')
    if (!postedOn) { skipped++; continue }
    const ext = col('externalId') >= 0 ? (r[col('externalId')] ?? '').trim() || null : null
    if (ext && existing.has(ext)) { duplicates++; continue }
    if (ext) existing.add(ext)
    const metrics: PostResult['metrics'] = {}
    p.mapping.forEach((f, i) => {
      if (f && !['date', 'title', 'type', 'permalink', 'externalId'].includes(f)) metrics[f as PostMetric] = parseCount(r[i] ?? '')
    })
    const title = col('title') >= 0 ? (r[col('title')] ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) : ''
    rows.push(newPostResult({
      source: 'import', importBatch: batchId, externalId: ext, postedOn, metrics,
      title: title || `Post ${postedOn}`, type: col('type') >= 0 ? parseType(r[col('type')] ?? '') : 'feed',
      permalink: col('permalink') >= 0 ? (r[col('permalink')] ?? '').trim() : '',
    }))
  }
  if (rows.length) {
    await db.transaction('rw', db.postResults, db.importBatches, async () => {
      await db.postResults.bulkAdd(rows)
      await db.importBatches.add({ id: batchId, fileName, rows: rows.length, importedAt: Date.now() })
    })
  }
  return { added: rows.length, duplicates, skipped, batchId: rows.length ? batchId : null }
}

export async function removeImportBatch(id: ID) {
  await db.transaction('rw', db.postResults, db.importBatches, async () => {
    await db.postResults.where('importBatch').equals(id).delete()
    await db.importBatches.delete(id)
  })
}
