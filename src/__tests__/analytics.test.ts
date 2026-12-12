import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import {
  buckets, byType, engagementRate, followerChange, followerSeries, guessMapping, interactions, parseCount, parseCsv, parseDate, periodRange, pooledEngagement, toCsv,
} from '../analytics/metrics'
import { importPostRows, newFollowerSnapshot, newPostResult, previewImport, removeImportBatch } from '../analytics/store'

const post = (over: Partial<ReturnType<typeof newPostResult>> = {}) => newPostResult({ title: 'p', postedOn: '2026-12-01', ...over })

describe('engagement', () => {
  it('returns null when nothing was recorded instead of zero', () => {
    const p = post()
    expect(interactions(p)).toBeNull()
    expect(engagementRate(p)).toBeNull()
  })
  it('computes interactions ÷ reach and ignores missing metrics', () => {
    const p = post({ metrics: { reach: 200, likes: 10, comments: 2, saves: 4, shares: null } })
    expect(interactions(p)).toBe(16)
    expect(engagementRate(p)).toBeCloseTo(8)
  })
  it('pools across posts rather than averaging rates', () => {
    const a = post({ metrics: { reach: 100, likes: 10 } })
    const b = post({ metrics: { reach: 900, likes: 10 } })
    expect(pooledEngagement([a, b])).toBeCloseTo(2)
  })
  it('compares formats', () => {
    const rows = byType([post({ type: 'reel', metrics: { reach: 100, likes: 5 } }), post({ type: 'feed', metrics: { reach: 50 } })], ['feed', 'story', 'carousel', 'reel'])
    expect(rows.find((r) => r.type === 'reel')!.engagement).toBeCloseTo(5)
    expect(rows.find((r) => r.type === 'story')!.posts).toBe(0)
  })
})

describe('periods and followers', () => {
  it('builds ranges ending today', () => {
    expect(periodRange('7d', '2026-12-12')).toEqual({ from: '2026-12-06', to: '2026-12-12' })
    expect(periodRange('last-month', '2026-12-12')).toEqual({ from: '2026-11-01', to: '2026-11-30' })
  })
  it('reports follower change in a range', () => {
    const s = followerSeries([
      newFollowerSnapshot({ date: '2026-11-01', followers: 1000 }),
      newFollowerSnapshot({ date: '2026-12-01', followers: 1100 }),
      newFollowerSnapshot({ date: '2026-12-10', followers: 1150 }),
    ])
    const fc = followerChange(s, { from: '2026-12-01', to: '2026-12-12' })
    expect(fc.latest).toBe(1150)
    expect(fc.change).toBe(50)
  })
  it('groups posts into weeks starting Monday', () => {
    const b = buckets([post({ postedOn: '2026-12-07', metrics: { reach: 10 } }), post({ postedOn: '2026-12-13', metrics: { reach: 5 } }), post({ postedOn: '2026-12-14' })], [], 'week')
    expect(b.map((x) => [x.key, x.posts, x.reach])).toEqual([['2026-12-14', 1, null], ['2026-12-07', 2, 15]])
  })
})

describe('csv', () => {
  it('parses quotes, semicolons and BOM', () => {
    expect(parseCsv('﻿a;b\n"x;1";"he said ""hi"""\n')).toEqual([['a', 'b'], ['x;1', 'he said "hi"']])
  })
  it('guards against spreadsheet formulas on export', () => {
    expect(toCsv([['=SUM(A1)', 3]])).toContain("'=SUM(A1)")
  })
  it('reads counts and dates the way exports write them', () => {
    expect(parseCount('1,234')).toBe(1234)
    expect(parseCount('12.5K')).toBe(12500)
    expect(parseCount('')).toBeNull()
    expect(parseDate('2026-12-03T10:00:00')).toBe('2026-12-03')
    expect(parseDate('12/25/2026')).toBe('2026-12-25')
  })
  it('guesses English and Indonesian headers', () => {
    const m = guessMapping(['Publish time', 'Jangkauan', 'Suka', 'Post ID'])
    expect(m).toEqual(['date', 'reach', 'likes', 'externalId'])
  })
})

describe('import', () => {
  beforeEach(async () => { await db.postResults.clear(); await db.importBatches.clear() })
  const csv = 'Post ID,Publish time,Post type,Description,Reach,Likes\n1,2026-12-01,IG reel,Hi,100,9\n2,2026-12-02,IG carousel,Yo,50,3\n3,,IG image,No date,10,1\n'
  it('imports rows, skips undated rows and repeated posts, and keeps them apart from manual data', async () => {
    await db.postResults.add(post({ title: 'mine' }))
    const r = await importPostRows(previewImport(parseCsv(csv)), 'export.csv')
    expect(r).toMatchObject({ added: 2, skipped: 1, duplicates: 0 })
    const again = await importPostRows(previewImport(parseCsv(csv)), 'export.csv')
    expect(again.added).toBe(0)
    expect(again.duplicates).toBe(2)
    const imported = await db.postResults.where('source').equals('import').toArray()
    expect(imported.map((p) => p.type).sort()).toEqual(['carousel', 'reel'])
    await removeImportBatch(r.batchId!)
    expect(await db.postResults.count()).toBe(1)
    expect((await db.postResults.toArray())[0].source).toBe('manual')
  })
})

describe('backup', () => {
  it('includes analytics tables', async () => {
    const { BACKUP_TABLES } = await import('../db/db')
    expect(BACKUP_TABLES).toEqual(expect.arrayContaining(['postResults', 'followerSnapshots', 'importBatches']))
  })
})
