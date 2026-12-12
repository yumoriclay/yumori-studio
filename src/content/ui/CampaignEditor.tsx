import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useConfirm, useToast } from '../../components/feedback'
import { Button, Field, Modal } from '../../components/ui'
import { db } from '../../db/db'
import { formatDate } from '../../lib/format'
import { deleteCampaign, parseDay } from '../store'
import { CAMPAIGN_COLORS, PLAN_STATUSES, type Campaign, type ContentPlan } from '../types'
import { STATUS_STYLE, TYPE_EMOJI } from './planStyle'

export function CampaignEditor({ campaign, isNew, onClose, onOpenPlan, onAddPlan }: {
  campaign: Campaign | null; isNew?: boolean; onClose: () => void
  onOpenPlan: (p: ContentPlan) => void; onAddPlan: (c: Campaign) => void
}) {
  const [c, setC] = useState<Campaign | null>(campaign)
  const confirm = useConfirm()
  const toast = useToast()
  useEffect(() => { setC(campaign) }, [campaign])
  const posts = useLiveQuery(async () => (campaign && !isNew ? (await db.plans.where('campaignId').equals(campaign.id).toArray()) : []), [campaign?.id, isNew]) ?? []
  if (!c) return null
  const set = (patch: Partial<Campaign>) => setC({ ...c, ...patch })
  const invalid = !c.name.trim() || !c.start || !c.end || c.end < c.start
  const save = async () => {
    await db.campaigns.put({ ...c, name: c.name.trim(), updatedAt: Date.now() })
    toast(isNew ? 'Campaign created' : 'Campaign saved')
    return true
  }
  const sorted = [...posts].sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || (a.time ?? '').localeCompare(b.time ?? ''))

  return (
    <Modal open onClose={onClose} title={isNew ? 'New campaign' : 'Campaign'} size="md"
      footer={<>
        {!isNew && <Button variant="ghost" className="mr-auto text-danger" icon={<Trash2 className="size-4" />} onClick={async () => {
          if (await confirm({ title: `Delete the campaign "${c.name}"?`, message: `Its ${posts.length} planned post${posts.length === 1 ? '' : 's'} stay in your planner, just without the campaign.`, confirmLabel: 'Delete', danger: true })) {
            await deleteCampaign(c.id); toast('Campaign deleted'); onClose()
          }
        }}>Delete</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button disabled={invalid} onClick={async () => { await save(); onClose() }}>{isNew ? 'Create campaign' : 'Save'}</Button>
      </>}>
      <div className="space-y-4">
        <Field label="Campaign name"><input className="field" value={c.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Sakura Season Drop" data-autofocus /></Field>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="mb-1 block text-[0.8rem] text-ink-soft">Starts</span>
            <input type="date" className="field" aria-label="Starts" value={c.start} onChange={(e) => set({ start: e.target.value, end: c.end < e.target.value ? e.target.value : c.end })} />
          </label>
          <label className="block"><span className="mb-1 block text-[0.8rem] text-ink-soft">Ends</span>
            <input type="date" className="field" aria-label="Ends" value={c.end} min={c.start} onChange={(e) => set({ end: e.target.value })} />
          </label>
        </div>
        {c.end < c.start && <p className="text-[0.8rem] text-danger">The end date must be on or after the start date.</p>}
        <div>
          <span className="mb-1 block text-[0.8rem] text-ink-soft">Colour on the calendar</span>
          <div role="radiogroup" aria-label="Campaign colour" className="flex gap-2">
            {CAMPAIGN_COLORS.map((col) => (
              <button key={col} type="button" role="radio" aria-checked={c.color === col} aria-label={col} onClick={() => set({ color: col })}
                className={`size-8 rounded-full ring-offset-2 ring-offset-paper transition ${c.color === col ? 'ring-2 ring-cocoa' : 'ring-1 ring-cocoa/15'}`} style={{ background: col }} />
            ))}
          </div>
        </div>
        <Field label="Goal"><input className="field" value={c.goal} onChange={(e) => set({ goal: e.target.value })} placeholder="e.g. Launch 4 sakura charms, 30 pre-orders" /></Field>
        <Field label="Notes"><textarea className="field" rows={3} value={c.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Ideas, discount codes, packaging…" /></Field>

        {!isNew && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="label mb-0">Posts in this campaign ({posts.length})</span>
              <Button size="sm" variant="outline" icon={<Plus className="size-4" />} disabled={invalid} onClick={async () => { await save(); onAddPlan(c) }}>Add post</Button>
            </div>
            {sorted.length === 0
              ? <p className="rounded-2xl bg-cream/70 p-3 text-[0.85rem] text-ink-soft">No posts yet. Add one here, or choose this campaign when you plan a post.</p>
              : (
                <ul className="space-y-1.5">
                  {sorted.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => onOpenPlan(p)} className="flex w-full items-center gap-2 rounded-xl bg-cream/70 px-3 py-2 text-left text-[0.86rem] hover:bg-petal/60">
                        <span aria-hidden>{TYPE_EMOJI[p.type]}</span>
                        <span className="min-w-0 flex-1 truncate">{p.title || 'Untitled post'}</span>
                        <span className="text-[0.75rem] text-ink-soft">{p.date ? formatDate(parseDay(p.date).getTime(), { day: 'numeric', month: 'short' }) : 'No date'}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[0.7rem] ${STATUS_STYLE[p.status]}`}>{PLAN_STATUSES.find((s) => s.id === p.status)?.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
          </div>
        )}
      </div>
    </Modal>
  )
}
