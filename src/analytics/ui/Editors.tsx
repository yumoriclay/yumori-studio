import { useLiveQuery } from 'dexie-react-hooks'
import { FileUp, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Select } from '../../components/controls'
import { useConfirm, useToast } from '../../components/feedback'
import { Button, Field, Modal } from '../../components/ui'
import { db } from '../../db/db'
import { todayKey } from '../../content/store'
import { PLAN_TYPES } from '../../content/types'
import { engagementRate, parseCsv, type ImportField } from '../metrics'
import { importPostRows, previewImport, type ImportPreview } from '../store'
import { POST_METRICS, type FollowerSnapshot, type PostResult } from '../types'

const numOrNull = (s: string) => (s.trim() === '' ? null : Math.max(0, Math.round(Number(s))))

export function PostResultEditor({ result, isNew, onClose }: { result: PostResult; isNew: boolean; onClose: () => void }) {
  const [r, setR] = useState(result)
  const confirm = useConfirm()
  const toast = useToast()
  useEffect(() => setR(result), [result])
  const plans = useLiveQuery(() => db.plans.orderBy('date').reverse().filter((p) => !!p.date).toArray(), []) ?? []
  const set = (patch: Partial<PostResult>) => setR({ ...r, ...patch })
  const er = engagementRate(r)
  const imported = r.source !== 'manual'
  const valid = !!r.postedOn && !!r.title.trim()

  const linkPlan = (id: string) => {
    const p = plans.find((x) => x.id === id)
    if (!p) return set({ planId: null })
    set({ planId: p.id, title: r.title.trim() ? r.title : p.title, type: p.type, postedOn: r.postedOn || p.date || '' })
  }

  return (
    <Modal open onClose={onClose} title={isNew ? 'Add post results' : imported ? 'Imported post' : 'Edit post results'} size="lg"
      footer={<>
        {!isNew && <Button variant="ghost" className="mr-auto text-danger" icon={<Trash2 className="size-4" />} onClick={async () => {
          if (await confirm({ title: `Delete the results for "${r.title}"?`, message: 'Only these numbers are removed — the planned post and design stay.', confirmLabel: 'Delete', danger: true })) {
            await db.postResults.delete(r.id); toast('Results deleted'); onClose()
          }
        }}>Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={!valid} onClick={async () => { await db.postResults.put({ ...r, title: r.title.trim(), updatedAt: Date.now() }); toast(isNew ? 'Results saved' : 'Changes saved'); onClose() }}>Save</Button>
      </>}>
      {imported && <p className="mb-4 rounded-2xl bg-sky-light px-3.5 py-2.5 text-[0.85rem] text-[#3c5f7d]">These numbers came from an imported file. Edits stay with this imported row; your manual entries are separate.</p>}
      <div className="grid gap-5 md:grid-cols-[1fr_1.2fr]">
        <div className="space-y-4">
          <label className="block"><span className="mb-1 block text-[0.8rem] text-ink-soft">Planned post (optional)</span>
            <select className="field" aria-label="Planned post" value={r.planId ?? ''} onChange={(e) => linkPlan(e.target.value)}>
              <option value="">Not linked</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.date} · {p.title || 'Untitled post'}</option>)}
            </select>
          </label>
          <Field label="Post title"><input className="field" value={r.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Strawberry charm restock" data-autofocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Format" value={r.type} options={PLAN_TYPES.map((t) => ({ id: t.id, label: t.label }))} onChange={(type) => set({ type })} />
            <label className="block"><span className="mb-1 block text-[0.8rem] text-ink-soft">Posted on</span>
              <input type="date" className="field" aria-label="Posted on" max={todayKey()} value={r.postedOn} onChange={(e) => set({ postedOn: e.target.value })} />
            </label>
          </div>
          <Field label="Link to the post (optional)"><input className="field" type="url" value={r.permalink} onChange={(e) => set({ permalink: e.target.value })} placeholder="https://www.instagram.com/p/…" /></Field>
          <Field label="Notes"><textarea className="field" rows={3} value={r.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="What worked? Music, time, hook…" /></Field>
        </div>
        <div>
          <p className="mb-3 text-[0.82rem] text-ink-soft">Copy the numbers from the post's <b>View insights</b> in the Instagram app. Leave a box empty if you don't have that number — it won't be counted as zero.</p>
          <div className="grid grid-cols-2 gap-3">
            {POST_METRICS.map((m) => (
              <label key={m.id} className="block">
                <span className="mb-1 block text-[0.8rem] text-ink-soft" title={'hint' in m ? m.hint : undefined}>{m.label}</span>
                <input type="number" inputMode="numeric" min={0} className="field tabular-nums" aria-label={m.label}
                  value={r.metrics[m.id] ?? ''} onChange={(e) => set({ metrics: { ...r.metrics, [m.id]: numOrNull(e.target.value) } })} />
              </label>
            ))}
          </div>
          <p className="mt-3 rounded-2xl bg-cream/70 px-3.5 py-2.5 text-[0.85rem]">
            Engagement rate: <b className="tabular-nums">{er == null ? '—' : `${er.toFixed(2)}%`}</b>
            <span className="block text-[0.75rem] text-ink-soft">(likes + comments + saves + shares) ÷ reach × 100</span>
          </p>
        </div>
      </div>
    </Modal>
  )
}

export function FollowerEditor({ snap, isNew, onClose }: { snap: FollowerSnapshot; isNew: boolean; onClose: () => void }) {
  const [s, setS] = useState(snap)
  const toast = useToast()
  const confirm = useConfirm()
  useEffect(() => setS(snap), [snap])
  return (
    <Modal open onClose={onClose} title={isNew ? 'Record followers' : 'Edit follower count'} size="sm"
      footer={<>
        {!isNew && <Button variant="ghost" className="mr-auto text-danger" onClick={async () => {
          if (await confirm({ title: 'Delete this follower count?', message: 'Only this one count is removed.', confirmLabel: 'Delete', danger: true })) { await db.followerSnapshots.delete(s.id); toast('Deleted'); onClose() }
        }}>Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={!s.date || !(s.followers >= 0)} onClick={async () => { await db.followerSnapshots.put(s); toast('Follower count saved'); onClose() }}>Save</Button>
      </>}>
      <div className="space-y-4">
        <p className="text-[0.85rem] text-ink-soft">Write down your follower count from your Instagram profile — once a week is plenty to see the trend.</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="mb-1 block text-[0.8rem] text-ink-soft">Date</span>
            <input type="date" className="field" aria-label="Date" max={todayKey()} value={s.date} onChange={(e) => setS({ ...s, date: e.target.value })} />
          </label>
          <label className="block"><span className="mb-1 block text-[0.8rem] text-ink-soft">Followers</span>
            <input type="number" inputMode="numeric" min={0} className="field tabular-nums" aria-label="Followers" value={Number.isNaN(s.followers) ? '' : s.followers}
              onChange={(e) => setS({ ...s, followers: Math.max(0, Math.round(Number(e.target.value))) })} data-autofocus />
          </label>
        </div>
        <Field label="Note (optional)"><input className="field" value={s.notes} onChange={(e) => setS({ ...s, notes: e.target.value })} placeholder="e.g. after the bazaar" /></Field>
      </div>
    </Modal>
  )
}

const FIELD_LABELS: Record<ImportField, string> = {
  date: 'Post date', title: 'Caption / title', type: 'Post type', permalink: 'Link', externalId: 'Post ID',
  ...Object.fromEntries(POST_METRICS.map((m) => [m.id, m.label])) as Record<(typeof POST_METRICS)[number]['id'], string>,
}

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const read = async (f: File) => {
    setError(null); setFile(f)
    if (f.size > 20 * 1024 * 1024) { setError('That file is larger than 20 MB — export a shorter date range.'); return }
    const table = parseCsv(await f.text())
    if (table.length < 2) { setError('No rows found. Choose a CSV file exported from Meta Business Suite or Instagram insights.'); setPreview(null); return }
    setPreview(previewImport(table))
  }

  const run = async () => {
    if (!preview || !file) return
    setBusy(true)
    try {
      const out = await importPostRows(preview, file.name)
      toast(`${out.added} post${out.added === 1 ? '' : 's'} imported${out.duplicates ? `, ${out.duplicates} already imported` : ''}${out.skipped ? `, ${out.skipped} without a readable date skipped` : ''}`, out.added ? 'success' : 'info')
      onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally { setBusy(false) }
  }

  return (
    <Modal open onClose={onClose} title="Import post insights" size="xl"
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button loading={busy} disabled={!preview || !preview.mapping.includes('date')} onClick={() => void run()}>Import {preview ? `${preview.rows.length} rows` : ''}</Button>
      </>}>
      <div className="space-y-4 text-[0.88rem]">
        <p className="text-ink-soft">
          In <b>Meta Business Suite → Insights → Content</b> you can export your posts as a CSV file. Choose that file here.
          Imported numbers are kept separate from the ones you type in, and posts already imported (same post ID) are skipped.
        </p>
        <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = '' }} />
        <Button variant="outline" icon={<FileUp className="size-4" />} onClick={() => input.current?.click()}>{file ? `Change file (${file.name})` : 'Choose CSV file'}</Button>
        {error && <p role="alert" className="rounded-2xl bg-petal px-3.5 py-2.5 text-danger">{error}</p>}
        {preview && (
          <>
            <p>Check that each column is matched to the right number. Columns set to “Ignore” are not imported.</p>
            {!preview.mapping.includes('date') && <p role="alert" className="text-danger">Choose which column holds the post date.</p>}
            <div className="overflow-x-auto rounded-2xl ring-1 ring-cocoa/10">
              <table className="min-w-full text-left text-[0.8rem]">
                <thead className="bg-cream/80">
                  <tr>{preview.headers.map((h, i) => (
                    <th key={i} className="min-w-36 px-2 py-2 align-top font-normal">
                      <span className="mb-1 block truncate font-medium text-cocoa-deep" title={h}>{h || `Column ${i + 1}`}</span>
                      <select className="field py-1 text-[0.78rem]" aria-label={`Use column ${h || i + 1} as`} value={preview.mapping[i] ?? ''}
                        onChange={(e) => {
                          const v = (e.target.value || null) as ImportField | null
                          setPreview({ ...preview, mapping: preview.mapping.map((m, j) => (j === i ? v : m === v ? null : m)) })
                        }}>
                        <option value="">Ignore</option>
                        {(Object.keys(FIELD_LABELS) as ImportField[]).map((f) => <option key={f} value={f}>{FIELD_LABELS[f]}</option>)}
                      </select>
                    </th>
                  ))}</tr>
                </thead>
                <tbody>
                  {preview.rows.slice(0, 5).map((r, i) => (
                    <tr key={i} className="border-t border-cocoa/10">{preview.headers.map((_, j) => <td key={j} className="max-w-48 truncate px-2 py-1.5">{r[j]}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            {preview.rows.length > 5 && <p className="text-ink-soft">…and {preview.rows.length - 5} more rows.</p>}
          </>
        )}
      </div>
    </Modal>
  )
}
