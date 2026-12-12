import { useLiveQuery } from 'dexie-react-hooks'
import { Download, ExternalLink, FileUp, Plus, Trash2, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useConfirm, useToast } from '../components/feedback'
import { Button, Chip, EmptyState, PageHeader } from '../components/ui'
import { db } from '../db/db'
import { downloadBlob } from '../lib/backup'
import { formatDate } from '../lib/format'
import { parseDay, todayKey } from '../content/store'
import { PLAN_TYPES, type PlanType } from '../content/types'
import { TYPE_EMOJI } from '../content/ui/planStyle'
import {
  PERIODS, buckets, byType, engagementRate, followerChange, followerSeries, inRange, interactions, periodRange, pooledEngagement, sum, toCsv, type PeriodId,
} from '../analytics/metrics'
import { newFollowerSnapshot, newPostResult, removeImportBatch } from '../analytics/store'
import { POST_METRICS, type FollowerSnapshot, type MetricSource, type PostResult } from '../analytics/types'
import { BarList, ColumnChart, LineChart, TYPE_COLORS, TableView, compact } from '../analytics/ui/charts'
import { FollowerEditor, ImportDialog, PostResultEditor } from '../analytics/ui/Editors'

type SourceView = 'manual' | 'import' | 'both'
type SortKey = 'engagement' | 'reach' | 'saves' | 'likes' | 'shares'
const typeLabel = (t: PlanType) => PLAN_TYPES.find((x) => x.id === t)!.label
const pct = (v: number | null) => (v == null ? '—' : `${v.toFixed(v >= 10 ? 1 : 2)}%`)
const num = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('en-US'))
const shortDay = (d: string) => parseDay(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export default function Analytics() {
  const [params, setParams] = useSearchParams()
  const toast = useToast()
  const confirm = useConfirm()
  const results = useLiveQuery(() => db.postResults.toArray(), [])
  const snaps = useLiveQuery(() => db.followerSnapshots.toArray(), [])
  const batches = useLiveQuery(() => db.importBatches.orderBy('importedAt').reverse().toArray(), []) ?? []

  const [period, setPeriod] = useState<PeriodId>('30d')
  const [source, setSource] = useState<SourceView | null>(null)
  const [type, setType] = useState<PlanType | 'all'>('all')
  const [sort, setSort] = useState<SortKey>('engagement')
  const [report, setReport] = useState<'week' | 'month'>('week')
  const [editing, setEditing] = useState<{ r: PostResult; isNew: boolean } | null>(null)
  const [snapEdit, setSnapEdit] = useState<{ s: FollowerSnapshot; isNew: boolean } | null>(null)
  const [importing, setImporting] = useState(false)

  // Opened from the planner: "Add results" for a published post.
  const planParam = params.get('plan')
  useEffect(() => {
    if (!planParam) return
    void db.plans.get(planParam).then((p) => {
      if (p) setEditing({ r: newPostResult({ planId: p.id, title: p.title, type: p.type, postedOn: p.date && p.date <= todayKey() ? p.date : todayKey() }), isNew: true })
      setParams({}, { replace: true })
    })
  }, [planParam, setParams])

  const hasManual = !!results?.some((r) => r.source === 'manual') || !!snaps?.some((s) => s.source === 'manual')
  const hasImport = !!results?.some((r) => r.source !== 'manual')
  // Default to one source so the same post is never counted twice by accident.
  const view: SourceView = source ?? (hasManual || !hasImport ? 'manual' : 'import')
  const matchSource = (s: MetricSource) => view === 'both' || (view === 'manual' ? s === 'manual' : s !== 'manual')

  const today = todayKey()
  const range = periodRange(period, today)
  const posts = useMemo(() => (results ?? []).filter((r) => matchSource(r.source) && (type === 'all' || r.type === type) && inRange(r.postedOn, range)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [results, view, type, period, today])
  const allSourcePosts = useMemo(() => (results ?? []).filter((r) => matchSource(r.source) && (type === 'all' || r.type === type)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [results, view, type])
  const series = useMemo(() => followerSeries((snaps ?? []).filter((s) => matchSource(s.source))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snaps, view])
  const seriesInRange = series.filter((s) => inRange(s.date, range))
  const fc = followerChange(series, range)

  if (!results || !snaps) return null

  const totalReach = sum(posts, 'reach')
  const er = pooledEngagement(posts)
  const reelPlays = sum(posts, 'videoViews')
  const saves = sum(posts, 'saves')
  const weekly = buckets(posts, seriesInRange, 'week').reverse()
  const reports = buckets(allSourcePosts, series, report).filter((b) => inRange(b.to, range) || inRange(b.from, range))
  const types = byType(posts, PLAN_TYPES.map((t) => t.id))
  const sortVal = (r: PostResult) => (sort === 'engagement' ? engagementRate(r) : r.metrics[sort] ?? null)
  const top = [...posts].filter((r) => sortVal(r) != null).sort((a, b) => (sortVal(b) ?? 0) - (sortVal(a) ?? 0)).slice(0, 8)
  const recentEntries = [...(results ?? [])].filter((r) => matchSource(r.source)).sort((a, b) => b.postedOn.localeCompare(a.postedOn))

  const exportCsv = () => {
    const rows = [...results].sort((a, b) => a.postedOn.localeCompare(b.postedOn))
    const head = ['Posted on', 'Title', 'Format', 'Source', ...POST_METRICS.map((m) => m.label), 'Interactions', 'Engagement rate %', 'Link', 'Notes']
    const body = rows.map((r) => [r.postedOn, r.title, typeLabel(r.type), r.source === 'manual' ? 'Manual' : 'Imported', ...POST_METRICS.map((m) => r.metrics[m.id] ?? null), interactions(r), engagementRate(r) == null ? null : Number(engagementRate(r)!.toFixed(2)), r.permalink, r.notes])
    const fol = [[], ['Follower counts'], ['Date', 'Followers', 'Source', 'Notes'], ...[...snaps].sort((a, b) => a.date.localeCompare(b.date)).map((s) => [s.date, s.followers, s.source === 'manual' ? 'Manual' : 'Imported', s.notes])]
    downloadBlob(new Blob([toCsv([head, ...body, ...fol])], { type: 'text/csv' }), `yumori-analytics-${today}.csv`)
    toast('Analytics exported as CSV')
  }

  const actions = (
    <>
      <Button variant="outline" icon={<Users className="size-4" />} onClick={() => setSnapEdit({ s: newFollowerSnapshot({ date: today }), isNew: true })}>Record followers</Button>
      <Button variant="outline" icon={<FileUp className="size-4" />} onClick={() => setImporting(true)}>Import file</Button>
      <Button icon={<Plus className="size-4" />} onClick={() => setEditing({ r: newPostResult({ postedOn: today }), isNew: true })}>Add post results</Button>
    </>
  )
  const dialogs = (
    <>
      {editing && <PostResultEditor result={editing.r} isNew={editing.isNew} onClose={() => setEditing(null)} />}
      {snapEdit && <FollowerEditor snap={snapEdit.s} isNew={snapEdit.isNew} onClose={() => setSnapEdit(null)} />}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </>
  )

  if (!results.length && !snaps.length) {
    return (
      <div>
        <PageHeader eyebrow="Analytics" title="How your posts are doing" decor="star" subtitle="Your own numbers, written down or imported — nothing here is guessed." actions={actions} />
        <EmptyState title="No numbers yet" decor="star" action={<div className="flex flex-wrap justify-center gap-2">{actions}</div>}>
          After a post has been live for a few days, open <b>View insights</b> on it in the Instagram app and add the numbers here.
          Write down your follower count now and then to see your growth.
        </EmptyState>
        <InstagramNote />
        {dialogs}
      </div>
    )
  }

  return (
    <div>
      <PageHeader eyebrow="Analytics" title="How your posts are doing" decor="star" subtitle="Your own numbers, written down or imported — nothing here is guessed." actions={actions} />

      {/* Filters: one row, above everything they scope */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <select className="field w-auto py-1.5 text-[0.85rem]" aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value as PeriodId)}>
          {PERIODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <div role="radiogroup" aria-label="Data source" className="inline-flex rounded-full bg-paper p-1 shadow-soft ring-1 ring-cocoa/10">
          {([['manual', 'Entered by me'], ['import', 'Imported'], ['both', 'Both']] as [SourceView, string][]).map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={view === id} onClick={() => setSource(id)}
              className={`rounded-full px-3 py-1 font-display text-[0.82rem] ${view === id ? 'bg-cocoa text-white' : 'text-cocoa-deep hover:bg-petal'}`}>{label}</button>
          ))}
        </div>
        <select className="field w-auto py-1.5 text-[0.85rem]" aria-label="Format" value={type} onChange={(e) => setType(e.target.value as PlanType | 'all')}>
          <option value="all">All formats</option>
          {PLAN_TYPES.map((t) => <option key={t.id} value={t.id}>{TYPE_EMOJI[t.id]} {t.label}</option>)}
        </select>
        <span className="text-[0.78rem] text-ink-soft">{range.from ? `${formatDate(parseDay(range.from).getTime())} – ${formatDate(parseDay(range.to).getTime())}` : 'All time'}</span>
        <Button size="sm" variant="ghost" className="ml-auto" icon={<Download className="size-4" />} onClick={exportCsv}>Export CSV</Button>
      </div>
      {view === 'both' && <p className="mb-4 rounded-2xl bg-butter-light px-3.5 py-2.5 text-[0.85rem] text-[#7a6224]">Showing typed-in and imported numbers together. If you entered a post by hand and also imported it, it is counted twice.</p>}

      {/* Headline numbers */}
      <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Followers" value={fc.latest == null ? '—' : fc.latest.toLocaleString('en-US')}
          delta={fc.change == null ? undefined : `${fc.change >= 0 ? '+' : '−'}${Math.abs(fc.change).toLocaleString('en-US')} since ${shortDay(fc.since!)}`} good={fc.change == null ? undefined : fc.change >= 0} />
        <Tile label="Posts measured" value={String(posts.length)} />
        <Tile label="Total reach" value={totalReach == null ? '—' : compact(totalReach)} />
        <Tile label="Engagement rate" value={pct(er)} hint="interactions ÷ reach" />
        <Tile label="Saves" value={saves == null ? '—' : compact(saves)} />
        <Tile label="Reel plays" value={reelPlays == null ? '—' : compact(reelPlays)} />
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <section className="card min-w-0 p-5" aria-labelledby="followers-h">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 id="followers-h" className="text-lg font-semibold">Followers</h2>
            <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setSnapEdit({ s: newFollowerSnapshot({ date: today }), isNew: true })}>Record</Button>
          </div>
          {seriesInRange.length >= 2 ? (
            <>
              <LineChart points={seriesInRange.map((s) => ({ x: s.date, y: s.followers, label: s.followers.toLocaleString('en-US') }))} valueLabel="Followers" xLabel={shortDay} />
              <TableView head={['Date', 'Followers']} rows={seriesInRange.map((s) => [shortDay(s.date), s.followers.toLocaleString('en-US')])} />
            </>
          ) : <p className="rounded-2xl bg-cream/70 p-4 text-[0.88rem] text-ink-soft">{seriesInRange.length === 1 ? 'One count in this period — record another one later to see the line.' : 'No follower counts in this period yet.'}</p>}
        </section>

        <section className="card min-w-0 p-5" aria-labelledby="reach-h">
          <h2 id="reach-h" className="mb-1 text-lg font-semibold">Reach per week</h2>
          <p className="mb-2 text-[0.78rem] text-ink-soft">Total reach of the posts published each week.</p>
          {weekly.some((w) => w.reach != null) ? (
            <>
              <ColumnChart bars={weekly.map((w) => ({ key: w.key, label: w.label, short: shortDay(w.from), value: w.reach }))} valueLabel="Reach" />
              <TableView head={['Week', 'Posts', 'Reach']} rows={weekly.map((w) => [w.label, w.posts, num(w.reach)])} />
            </>
          ) : <p className="rounded-2xl bg-cream/70 p-4 text-[0.88rem] text-ink-soft">No reach recorded in this period.</p>}
        </section>

        <section className="card min-w-0 p-5" aria-labelledby="types-h">
          <h2 id="types-h" className="mb-1 text-lg font-semibold">Which formats work best</h2>
          <p className="mb-4 text-[0.78rem] text-ink-soft">Engagement rate by format (all interactions ÷ all reach), with the number of posts.</p>
          <BarList format={(v) => `${v.toFixed(2)}%`} rows={types.map((t) => ({ key: t.type, label: typeLabel(t.type), color: TYPE_COLORS[t.type], value: t.engagement, note: t.posts ? `${t.posts} post${t.posts === 1 ? '' : 's'} · avg reach ${t.avgReach == null ? '—' : compact(t.avgReach)}` : undefined }))} />
          <TableView head={['Format', 'Posts', 'Engagement', 'Avg reach', 'Avg saves']} rows={types.map((t) => [typeLabel(t.type), t.posts, pct(t.engagement), t.avgReach == null ? '—' : Math.round(t.avgReach).toLocaleString('en-US'), t.avgSaves == null ? '—' : t.avgSaves.toFixed(1)])} />
        </section>

        <section className="card min-w-0 p-5" aria-labelledby="top-h">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="top-h" className="text-lg font-semibold">Top posts</h2>
            <select className="field w-auto py-1 text-[0.82rem]" aria-label="Rank top posts by" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="engagement">By engagement rate</option><option value="reach">By reach</option><option value="saves">By saves</option><option value="likes">By likes</option><option value="shares">By shares</option>
            </select>
          </div>
          {top.length === 0 ? <p className="rounded-2xl bg-cream/70 p-4 text-[0.88rem] text-ink-soft">No posts with {sort === 'engagement' ? 'reach and interactions' : sort} in this period.</p> : (
            <ol className="space-y-1.5">
              {top.map((r, i) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setEditing({ r, isNew: false })} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-[0.86rem] hover:bg-petal/50">
                    <span className="w-5 text-center font-display text-cocoa">{i + 1}</span>
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: TYPE_COLORS[r.type] }} aria-hidden />
                    <span className="min-w-0 flex-1"><span className="block truncate text-cocoa-deep">{r.title}</span><span className="text-[0.72rem] text-ink-soft">{typeLabel(r.type)} · {shortDay(r.postedOn)}{r.source !== 'manual' ? ' · imported' : ''}</span></span>
                    <span className="shrink-0 font-semibold tabular-nums text-ink">{sort === 'engagement' ? pct(engagementRate(r)) : num(r.metrics[sort])}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Reports */}
      <section className="card mt-5 p-5" aria-labelledby="reports-h">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="reports-h" className="text-lg font-semibold">{report === 'week' ? 'Weekly' : 'Monthly'} report</h2>
          <div className="flex gap-1.5">
            <Chip active={report === 'week'} onClick={() => setReport('week')}>Weekly</Chip>
            <Chip active={report === 'month'} onClick={() => setReport('month')}>Monthly</Chip>
          </div>
        </div>
        {reports.length === 0 ? <p className="text-[0.88rem] text-ink-soft">Nothing recorded in this period.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-[0.85rem] tabular-nums">
              <thead className="text-[0.75rem] text-ink-soft"><tr>{['Period', 'Posts', 'Reach', 'Impressions', 'Interactions', 'Saves', 'Engagement', 'Followers'].map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {reports.map((b) => (
                  <tr key={b.key} className="border-t border-cocoa/10">
                    <td className="px-2 py-2 text-cocoa-deep">{b.label}</td><td className="px-2">{b.posts}</td><td className="px-2">{num(b.reach)}</td><td className="px-2">{num(b.impressions)}</td>
                    <td className="px-2">{num(b.interactions)}</td><td className="px-2">{num(b.saves)}</td><td className="px-2">{pct(b.engagement)}</td>
                    <td className="px-2">{b.followerChange == null ? '—' : `${b.followerChange >= 0 ? '+' : '−'}${Math.abs(b.followerChange).toLocaleString('en-US')}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Entries */}
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <section className="card min-w-0 p-5" aria-labelledby="entries-h">
          <h2 id="entries-h" className="mb-3 text-lg font-semibold">All post entries ({recentEntries.length})</h2>
          <ul className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
            {recentEntries.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setEditing({ r, isNew: false })} className="flex w-full items-center gap-3 rounded-xl bg-cream/60 px-3 py-2 text-left text-[0.85rem] hover:bg-petal/50">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: TYPE_COLORS[r.type] }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{r.title}</span>
                  <span className="shrink-0 text-[0.75rem] text-ink-soft">{shortDay(r.postedOn)} · reach {num(r.metrics.reach)} · {pct(engagementRate(r))}</span>
                  {r.source !== 'manual' && <span className="rounded-full bg-sky-light px-2 text-[0.68rem] text-[#3c5f7d]">imported</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="card min-w-0 space-y-5 p-5">
          <div>
            <h2 className="mb-2 text-lg font-semibold">Follower counts</h2>
            {snaps.length === 0 ? <p className="text-[0.85rem] text-ink-soft">None yet.</p> : (
              <ul className="max-h-48 space-y-1 overflow-y-auto text-[0.85rem]">
                {[...snaps].sort((a, b) => b.date.localeCompare(a.date)).map((s) => (
                  <li key={s.id}><button type="button" className="flex w-full justify-between rounded-lg px-2 py-1 hover:bg-petal/50" onClick={() => setSnapEdit({ s, isNew: false })}>
                    <span>{formatDate(parseDay(s.date).getTime())}{s.notes ? ` · ${s.notes}` : ''}</span><span className="tabular-nums">{s.followers.toLocaleString('en-US')}</span>
                  </button></li>
                ))}
              </ul>
            )}
          </div>
          {batches.length > 0 && (
            <div>
              <h2 className="mb-2 text-lg font-semibold">Imported files</h2>
              <ul className="space-y-1.5 text-[0.85rem]">
                {batches.map((b) => (
                  <li key={b.id} className="flex items-center gap-2 rounded-xl bg-cream/60 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate">{b.fileName}</span>
                    <span className="text-[0.75rem] text-ink-soft">{b.rows} rows · {formatDate(b.importedAt)}</span>
                    <button type="button" aria-label={`Remove import ${b.fileName}`} className="grid size-8 place-items-center rounded-full hover:bg-petal" onClick={async () => {
                      if (await confirm({ title: `Remove "${b.fileName}"?`, message: `The ${b.rows} imported post rows from this file are removed. Numbers you typed in are not touched.`, confirmLabel: 'Remove import', danger: true })) { await removeImportBatch(b.id); toast('Import removed') }
                    }}><Trash2 className="size-4" /></button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
      <InstagramNote />
      {dialogs}
    </div>
  )
}

function Tile({ label, value, delta, good, hint }: { label: string; value: string; delta?: string; good?: boolean; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-[0.8rem] text-ink-soft">{label}</p>
      <p className="mt-1 font-display text-[1.6rem] font-semibold leading-none text-cocoa-deep">{value}</p>
      {delta && <p className={`mt-1.5 text-[0.75rem] ${good ? 'text-[#41633a]' : 'text-danger'}`}>{good ? '▲' : '▼'} {delta}</p>}
      {hint && !delta && <p className="mt-1.5 text-[0.72rem] text-ink-soft">{hint}</p>}
    </div>
  )
}

function InstagramNote() {
  return (
    <section className="card mt-5 flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
      <div className="flex-1">
        <h2 className="font-display text-[1rem] text-cocoa-deep">Instagram connection: not set up</h2>
        <p className="text-[0.85rem] text-ink-soft">Automatic insights need an Instagram professional account, a Meta developer app and a small private server to keep the access key secret. Until then, type numbers in or import the CSV export.</p>
      </div>
      <Link to="/settings#instagram" className="inline-flex shrink-0 items-center gap-1.5 font-display text-[0.88rem] text-cocoa hover:underline">What's needed <ExternalLink className="size-4" /></Link>
    </section>
  )
}
