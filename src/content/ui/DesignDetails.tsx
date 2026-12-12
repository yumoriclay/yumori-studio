import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarPlus, MessageSquareText, Pencil } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button, Modal } from '../../components/ui'
import { db } from '../../db/db'
import { getFormat } from '../../design/formats'
import { TEMPLATES } from '../../design/templates'
import type { Design } from '../../design/types'
import { formatDate, formatDateTime } from '../../lib/format'
import { formatTags, parseTags } from '../captionKit'
import { newPlan, parseDay, savePlan } from '../store'
import { PLAN_STATUSES } from '../types'
import { CopyButton, fullCaption } from './shared'

export const planTypeForDesign = (d: Pick<Design, 'formatId' | 'pages'>) =>
  d.pages.length > 1 ? 'carousel' as const : d.formatId === 'story' ? 'story' as const : d.formatId === 'reel-cover' ? 'reel' as const : 'feed' as const

export async function planDesign(d: Design) {
  const p = newPlan({ title: d.name, type: planTypeForDesign(d), status: d.status === 'ready' ? 'ready' : d.status === 'published' ? 'published' : 'draft', designId: d.id, productId: d.product?.productId ?? null, caption: d.caption, hashtags: d.hashtags })
  await savePlan(p)
  return p
}

/** Everything stored with a design: caption, dates, exports and plans. */
export function DesignDetails({ design, onClose }: { design: Design | null; onClose: () => void }) {
  const nav = useNavigate()
  const plans = useLiveQuery(async () => (design ? db.plans.where('designId').equals(design.id).toArray() : []), [design?.id]) ?? []
  const product = useLiveQuery(async () => (design?.product?.productId ? (await db.products.get(design.product.productId)) ?? null : null), [design?.product?.productId])
  if (!design) return null
  const fmt = getFormat(design.formatId)
  const tpl = TEMPLATES.find((t) => t.id === design.templateId)
  const tags = parseTags(design.hashtags)
  const row = (k: string, v: string) => <div className="flex justify-between gap-3 py-1"><dt className="text-ink-soft">{k}</dt><dd className="text-right text-cocoa-deep">{v}</dd></div>
  return (
    <Modal open onClose={onClose} title={design.name} size="md"
      footer={<>
        <Button variant="ghost" onClick={onClose}>Close</Button>
        <Button variant="outline" icon={<MessageSquareText className="size-4" />} onClick={() => nav(`/captions?design=${design.id}`)}>Write caption</Button>
        <Button icon={<Pencil className="size-4" />} onClick={() => nav(`/studio/d/${design.id}`)}>Open</Button>
      </>}>
      <div className="space-y-5 text-[0.88rem]">
        <dl className="divide-y divide-cocoa/10">
          {row('Format', `${fmt?.label ?? design.formatId} · ${design.width}×${design.height}`)}
          {design.pages.length > 1 && row('Slides', String(design.pages.length))}
          {row('Template', tpl?.name ?? 'Blank / custom')}
          {row('Product', product ? product.name : design.product ? 'Product no longer in library' : '—')}
          {row('Created', formatDateTime(design.createdAt))}
          {row('Last modified', formatDateTime(design.updatedAt))}
        </dl>
        <section>
          <h3 className="label">Caption</h3>
          {design.caption.trim() || tags.length
            ? <>
              <p className="max-h-44 overflow-y-auto whitespace-pre-line rounded-2xl bg-cream/70 p-3 leading-relaxed">{design.caption || <i className="text-ink-soft">No caption text</i>}</p>
              {tags.length > 0 && <p className="mt-1.5 text-[#5d7fa0]">{formatTags(tags)}</p>}
              <div className="mt-2"><CopyButton text={fullCaption(design.caption, design.hashtags)} /></div>
            </>
            : <p className="text-ink-soft">No caption yet.</p>}
        </section>
        <section>
          <h3 className="label">Export history</h3>
          {design.exports.length === 0
            ? <p className="text-ink-soft">Not exported yet.</p>
            : (
              <ul className="space-y-1">
                {[...design.exports].reverse().slice(0, 10).map((e, i) => (
                  <li key={i} className="flex justify-between gap-3"><span className="truncate">{e.fileName}</span><span className="shrink-0 text-ink-soft">{e.format.toUpperCase()} · {e.width}×{e.height} · {formatDate(e.at)}</span></li>
                ))}
              </ul>
            )}
        </section>
        <section>
          <h3 className="label">In the planner</h3>
          {plans.length > 0 && (
            <ul className="mb-2 space-y-1">
              {plans.map((p) => (
                <li key={p.id}><button type="button" className="text-cocoa underline-offset-2 hover:underline" onClick={() => nav(`/planner?edit=${p.id}`)}>
                  {p.title || 'Untitled post'} · {p.date ? formatDate(parseDay(p.date).getTime()) : 'no date'} · {PLAN_STATUSES.find((s) => s.id === p.status)?.label}
                </button></li>
              ))}
            </ul>
          )}
          <Button size="sm" variant="outline" icon={<CalendarPlus className="size-4" />} onClick={async () => { const p = await planDesign(design); nav(`/planner?edit=${p.id}`) }}>Plan this post</Button>
        </section>
      </div>
    </Modal>
  )
}
