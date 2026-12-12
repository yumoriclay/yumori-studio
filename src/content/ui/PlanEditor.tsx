import { useLiveQuery } from 'dexie-react-hooks'
import { BarChart3, Copy, ExternalLink, Library, Link2, Trash2, Unlink, Wand2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Select } from '../../components/controls'
import { useConfirm, useToast } from '../../components/feedback'
import { Button, Field, Modal } from '../../components/ui'
import { db } from '../../db/db'
import { usePreferences } from '../../hooks/usePreferences'
import type { Design } from '../../design/types'
import type { VideoProject } from '../../video/types'
import { formatTags, generateCaption, generateHashtags, parseTags } from '../captionKit'
import { captionProduct, duplicatePlan, savePlan } from '../store'
import {
  CAPTION_CATEGORIES, CAPTION_LANGS, CAPTION_TONES, PLAN_STATUSES, PLAN_TYPES, type CaptionCategory, type CaptionLang, type CaptionTone, type ContentPlan,
} from '../types'
import { CaptionPicker, CaptionTextarea, CopyButton, HashtagField, WorkPicker, WorkThumb, fullCaption } from './shared'
import { STATUS_STYLE } from './planStyle'

export const REMINDER_OPTIONS = [
  { id: 'none', label: 'No reminder' },
  { id: '0', label: 'At the planned time' },
  { id: '15', label: '15 minutes before' },
  { id: '60', label: '1 hour before' },
  { id: '1440', label: '1 day before' },
] as const

export function PlanEditor({ plan, onClose, isNew }: { plan: ContentPlan | null; onClose: () => void; isNew?: boolean }) {
  const [p, setP] = useState<ContentPlan | null>(plan)
  const [pick, setPick] = useState<'design' | 'video' | 'caption' | null>(null)
  const [markDesign, setMarkDesign] = useState(true)
  const [gen, setGen] = useState<{ category: CaptionCategory; lang: CaptionLang; tone: CaptionTone; v: number }>({ category: 'daily', lang: 'id', tone: 'friendly', v: 0 })
  const confirm = useConfirm()
  const toast = useToast()
  const prefs = usePreferences()
  const nav = useNavigate()
  useEffect(() => { setP(plan) }, [plan])

  const products = useLiveQuery(() => db.products.filter((x) => !x.archived || x.id === plan?.productId).sortBy('name'), [plan?.productId]) ?? []
  const campaigns = useLiveQuery(() => db.campaigns.orderBy('start').toArray(), []) ?? []
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? []
  const design = useLiveQuery(async () => (p?.designId ? (await db.designs.get(p.designId)) ?? null : null), [p?.designId])
  const video = useLiveQuery(async () => (p?.videoId ? (await db.videoProjects.get(p.videoId)) ?? null : null), [p?.videoId])
  const product = products.find((x) => x.id === p?.productId)
  const cp = useMemo(() => captionProduct(product, prefs.currency, categories.find((c) => c.id === product?.categoryId)?.name), [product, prefs.currency, categories])

  if (!p) return null
  const set = (patch: Partial<ContentPlan>) => setP({ ...p, ...patch })

  const linkDesign = (d: Design) => {
    const patch: Partial<ContentPlan> = { designId: d.id }
    if (!p.caption.trim() && d.caption.trim()) patch.caption = d.caption
    if (!p.hashtags.trim() && d.hashtags.trim()) patch.hashtags = d.hashtags
    if (!p.productId && d.product?.productId) patch.productId = d.product.productId
    if (!p.title.trim()) patch.title = d.name
    if (d.pages.length > 1) patch.type = 'carousel'
    else if (d.formatId === 'story') patch.type = 'story'
    set(patch)
  }
  const linkVideo = (v: VideoProject) => set({ videoId: v.id, title: p.title.trim() ? p.title : v.name, type: v.formatId === 'story' ? 'story' : v.formatId === 'reel' ? 'reel' : p.type })

  const writeForMe = async (next = false) => {
    if (p.caption.trim() && !(await confirm({ title: 'Replace the caption?', message: 'The caption of this post will be replaced by a new one.', confirmLabel: 'Replace' }))) return
    const v = next ? gen.v + 1 : gen.v
    setGen({ ...gen, v })
    set({
      caption: generateCaption({ category: gen.category, lang: gen.lang, tone: gen.tone, product: cp, variant: v }),
      hashtags: p.hashtags.trim() ? p.hashtags : formatTags(generateHashtags({ category: gen.category, tone: gen.tone, product: cp, variant: v })),
    })
  }

  // Opening linked work leaves the planner, so the plan is saved first.
  const openWork = async (to: string) => {
    await savePlan({ ...p, title: p.title.trim() || 'Untitled post' })
    nav(to)
  }

  const designNeedsMark = p.status === 'published' && design && design.status !== 'published'
  const save = async () => {
    await savePlan({ ...p, title: p.title.trim() || 'Untitled post' })
    if (designNeedsMark && markDesign) await db.designs.update(design.id, { status: 'published', updatedAt: Date.now() })
    toast(isNew ? 'Added to your planner' : 'Plan saved')
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={isNew ? 'Plan a post' : 'Edit plan'} size="lg"
      footer={<>
        {!isNew && <Button variant="ghost" className="mr-auto text-danger" icon={<Trash2 className="size-4" />} onClick={async () => {
          if (await confirm({ title: `Delete "${p.title || 'this plan'}"?`, message: 'Only the plan is removed. Linked designs, videos and captions stay in your studio.', confirmLabel: 'Delete', danger: true })) {
            await db.plans.delete(p.id); await db.postResults.where('planId').equals(p.id).modify({ planId: null }); toast('Plan deleted'); onClose()
          }
        }}>Delete</Button>}
        {!isNew && <Button variant="outline" icon={<Copy className="size-4" />} onClick={async () => { await savePlan(p); await duplicatePlan(p); toast('Plan duplicated'); onClose() }}>Duplicate</Button>}
        {!isNew && p.status === 'published' && <Button variant="outline" icon={<BarChart3 className="size-4" />} onClick={() => void openWork(`/analytics?plan=${p.id}`)}>Add results</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={() => void save()}>{isNew ? 'Add to planner' : 'Save'}</Button>
      </>}>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-4">
          <Field label="Title"><input className="field" value={p.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Strawberry mushroom restock" data-autofocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Content type" value={p.type} options={PLAN_TYPES.map((t) => ({ id: t.id, label: t.label }))} onChange={(type) => set({ type })} />
            <label className="block">
              <span className="mb-1 block text-[0.8rem] text-ink-soft">Status</span>
              <select className={`field ${STATUS_STYLE[p.status]}`} aria-label="Status" value={p.status} onChange={(e) => set({ status: e.target.value as ContentPlan['status'] })}>
                {PLAN_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
          </div>
          {designNeedsMark && (
            <label className="flex items-start gap-2 rounded-2xl bg-sky-light px-3 py-2.5 text-[0.85rem]">
              <input type="checkbox" className="mt-0.5 size-4 accent-[#ab706d]" checked={markDesign} onChange={(e) => setMarkDesign(e.target.checked)} />
              <span>Also mark the design “{design.name}” as Published</span>
            </label>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1 block text-[0.8rem] text-ink-soft">Date</span>
              <input type="date" className="field" value={p.date ?? ''} onChange={(e) => set({ date: e.target.value || null, remindedFor: null })} aria-label="Date" />
            </label>
            <label className="block"><span className="mb-1 block text-[0.8rem] text-ink-soft">Time</span>
              <input type="time" className="field" value={p.time ?? ''} onChange={(e) => set({ time: e.target.value || null, remindedFor: null })} disabled={!p.date} aria-label="Time" />
            </label>
          </div>
          <div>
            <Select label="Reminder" value={p.remindBefore == null ? 'none' : String(p.remindBefore) as (typeof REMINDER_OPTIONS)[number]['id']}
              options={REMINDER_OPTIONS.map((o) => ({ id: o.id, label: o.label }))}
              onChange={(v) => set({ remindBefore: v === 'none' ? null : Number(v), remindedFor: null })} />
            {p.remindBefore != null && <p className="mt-1 text-[0.75rem] text-ink-soft">{p.date ? 'Shown while YUMORI STUDIO is open. For phone alerts when it\'s closed, use “Add to my calendar”.' : 'Pick a date for the reminder to work.'}</p>}
          </div>
          <label className="block"><span className="mb-1 block text-[0.8rem] text-ink-soft">Product</span>
            <select className="field" aria-label="Product" value={p.productId ?? ''} onChange={(e) => set({ productId: e.target.value || null })}>
              <option value="">No product</option>
              {products.map((x) => <option key={x.id} value={x.id}>{x.name}{x.archived ? ' (archived)' : ''}</option>)}
            </select>
          </label>
          <label className="block"><span className="mb-1 block text-[0.8rem] text-ink-soft">Campaign</span>
            <select className="field" aria-label="Campaign" value={p.campaignId ?? ''} onChange={(e) => set({ campaignId: e.target.value || null })}>
              <option value="">Not part of a campaign</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>

          {/* Linked work */}
          <div className="space-y-2">
            <span className="label">Design &amp; video</span>
            <LinkedRow label="Design" name={design?.name} blob={design?.thumb} onOpen={design ? () => void openWork(`/studio/d/${design.id}`) : undefined}
              onLink={() => setPick('design')} onUnlink={() => set({ designId: null })} />
            <LinkedRow label="Video" video name={video?.name} blob={video?.thumb} onOpen={video ? () => void openWork(`/video/${video.id}`) : undefined}
              onLink={() => setPick('video')} onUnlink={() => set({ videoId: null })} />
            {design && design.caption.trim() && design.caption !== p.caption && (
              <Button size="sm" variant="ghost" onClick={() => set({ caption: design.caption, hashtags: design.hashtags || p.hashtags })}>Use the design's caption</Button>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <CaptionTextarea value={p.caption} onChange={(caption) => set({ caption })} rows={9} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" icon={<Library className="size-4" />} onClick={() => setPick('caption')}>Pick from library</Button>
            <CopyButton text={fullCaption(p.caption, p.hashtags)} label="Copy" />
          </div>
          <details className="rounded-2xl bg-cream/70 p-3 ring-1 ring-cocoa/10">
            <summary className="cursor-pointer font-display text-[0.88rem] text-cocoa-deep">✨ Write a caption for me</summary>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="col-span-2"><Select label="Caption type" value={gen.category} options={CAPTION_CATEGORIES.map((c) => ({ id: c.id, label: c.label }))} onChange={(category) => setGen({ ...gen, category })} /></div>
              <Select label="Language" value={gen.lang} options={CAPTION_LANGS.map((c) => ({ id: c.id, label: c.label }))} onChange={(lang) => setGen({ ...gen, lang })} />
              <Select label="Tone" value={gen.tone} options={CAPTION_TONES.map((c) => ({ id: c.id, label: c.label }))} onChange={(tone) => setGen({ ...gen, tone })} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" icon={<Wand2 className="size-4" />} onClick={() => void writeForMe()}>Write</Button>
              <Button size="sm" variant="ghost" disabled={!p.caption.trim()} onClick={() => void writeForMe(true)}>Another version</Button>
            </div>
          </details>
          <HashtagField value={p.hashtags} onChange={(hashtags) => set({ hashtags })}
            onSuggest={() => set({ hashtags: formatTags(parseTags(`${p.hashtags} ${generateHashtags({ category: gen.category, tone: gen.tone, product: cp }).join(' ')}`).slice(0, Math.max(5, parseTags(p.hashtags).length))) })} />
          <Field label="Notes"><textarea className="field" rows={3} value={p.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Props, music idea, best time to post…" /></Field>
        </div>
      </div>
      <WorkPicker open={pick === 'design'} kind="design" selected={p.designId} onClose={() => setPick(null)} onPick={(d) => linkDesign(d as Design)} />
      <WorkPicker open={pick === 'video'} kind="video" selected={p.videoId} onClose={() => setPick(null)} onPick={(v) => linkVideo(v as VideoProject)} />
      <CaptionPicker open={pick === 'caption'} onClose={() => setPick(null)} onPick={async (c) => {
        if (p.caption.trim() && p.caption !== c.text && !(await confirm({ title: 'Replace the caption?', message: `The caption will be replaced by “${c.title}”.`, confirmLabel: 'Replace' }))) return
        set({ caption: c.text, hashtags: c.hashtags || p.hashtags })
      }} />
    </Modal>
  )
}

function LinkedRow({ label, name, blob, video, onOpen, onLink, onUnlink }: {
  label: string; name?: string; blob?: Blob; video?: boolean; onOpen?: () => void; onLink: () => void; onUnlink: () => void
}) {
  if (!name) {
    return <Button size="sm" variant="outline" icon={<Link2 className="size-4" />} onClick={onLink}>Link a {label.toLowerCase()}</Button>
  }
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-cream/70 p-2 ring-1 ring-cocoa/10">
      <WorkThumb blob={blob} video={video} />
      <div className="min-w-0 flex-1">
        <p className="text-[0.72rem] text-ink-soft">{label}</p>
        <p className="truncate text-[0.88rem] text-cocoa-deep">{name}</p>
      </div>
      {onOpen && <button type="button" onClick={onOpen} className="grid size-9 place-items-center rounded-full hover:bg-petal" aria-label={`Open ${label.toLowerCase()}`} title="Save plan and open"><ExternalLink className="size-4" /></button>}
      <button type="button" className="grid size-9 place-items-center rounded-full hover:bg-petal" aria-label={`Change ${label.toLowerCase()}`} title="Change" onClick={onLink}><Link2 className="size-4" /></button>
      <button type="button" className="grid size-9 place-items-center rounded-full hover:bg-petal" aria-label={`Unlink ${label.toLowerCase()}`} title="Unlink" onClick={onUnlink}><Unlink className="size-4" /></button>
    </div>
  )
}
