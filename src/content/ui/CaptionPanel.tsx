import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarPlus, Library, Wand2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Select } from '../../components/controls'
import { useConfirm } from '../../components/feedback'
import { Button } from '../../components/ui'
import { db } from '../../db/db'
import { TEMPLATES } from '../../design/templates'
import type { Design } from '../../design/types'
import { formatTags, generateCaption, generateHashtags, parseTags, type CaptionProduct } from '../captionKit'
import { CAPTION_CATEGORIES, CAPTION_LANGS, CAPTION_TONES, PLAN_STATUSES, type CaptionCategory, type CaptionLang, type CaptionTone } from '../types'
import { planDesign } from './DesignDetails'
import { CaptionPicker, CaptionTextarea, CopyButton, HashtagField, fullCaption } from './shared'

/** Template category → caption type. */
const FROM_TEMPLATE: Record<string, CaptionCategory> = {
  'Daily Product': 'daily', 'New Arrival': 'new-arrival', Restock: 'restock', 'Best Seller': 'best-seller', 'Product Details': 'intro',
  'Custom Order': 'custom-order', 'Behind the Scenes': 'bts', Promotion: 'promo', Announcement: 'story', 'Customer Love': 'thanks',
}

/** The product values that were put into the design (never re-read from the library). */
function designProduct(d: Design): CaptionProduct | undefined {
  const v = d.product?.values
  if (!v) return undefined
  return { name: v['product.name'], price: v['product.price'], short: v['product.shortDescription'], material: v['product.material'], size: v['product.size'], color: v['product.color'], category: v['product.category'] }
}

/** Caption & hashtags side panel inside the design editor. */
export function CaptionPanel({ design, onChange }: { design: Design; onChange: (patch: Partial<Design>) => void }) {
  const tpl = TEMPLATES.find((t) => t.id === design.templateId)
  const [gen, setGen] = useState<{ category: CaptionCategory; lang: CaptionLang; tone: CaptionTone; v: number }>({ category: (tpl && FROM_TEMPLATE[tpl.category]) || 'daily', lang: 'id', tone: 'friendly', v: 0 })
  const [picking, setPicking] = useState(false)
  const confirm = useConfirm()
  const nav = useNavigate()
  const plans = useLiveQuery(() => db.plans.where('designId').equals(design.id).toArray(), [design.id]) ?? []
  const product = designProduct(design)

  const write = async (next: boolean) => {
    if (design.caption.trim() && !(await confirm({ title: 'Replace the caption?', message: 'The caption of this design will be replaced by a new one.', confirmLabel: 'Replace' }))) return
    const v = next ? gen.v + 1 : gen.v
    setGen({ ...gen, v })
    onChange({
      caption: generateCaption({ category: gen.category, lang: gen.lang, tone: gen.tone, product, variant: v }),
      hashtags: design.hashtags.trim() ? design.hashtags : formatTags(generateHashtags({ category: gen.category, tone: gen.tone, product, variant: v })),
    })
  }

  const plan = async () => {
    const p = await planDesign(design)
    nav(`/planner?edit=${p.id}`)
  }

  return (
    <div className="space-y-4 p-4">
      <p className="text-[0.8rem] text-ink-soft">Saved with this design. Copy it when you post on Instagram.</p>
      <CaptionTextarea value={design.caption} onChange={(caption) => onChange({ caption })} rows={8} />
      <div className="flex flex-wrap gap-2">
        <CopyButton text={fullCaption(design.caption, design.hashtags)} label="Copy" />
        <Button size="sm" variant="outline" icon={<Library className="size-4" />} onClick={() => setPicking(true)}>From library</Button>
      </div>
      <details className="rounded-2xl bg-cream/70 p-3 ring-1 ring-cocoa/10">
        <summary className="cursor-pointer font-display text-[0.85rem] text-cocoa-deep">✨ Write a caption for me</summary>
        <div className="mt-3 space-y-2">
          <Select label="Caption type" value={gen.category} options={CAPTION_CATEGORIES.map((c) => ({ id: c.id, label: c.label }))} onChange={(category) => setGen({ ...gen, category })} />
          <div className="grid grid-cols-2 gap-2">
            <Select label="Language" value={gen.lang} options={CAPTION_LANGS.map((c) => ({ id: c.id, label: c.label }))} onChange={(lang) => setGen({ ...gen, lang })} />
            <Select label="Tone" value={gen.tone} options={CAPTION_TONES.map((c) => ({ id: c.id, label: c.label }))} onChange={(tone) => setGen({ ...gen, tone })} />
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" icon={<Wand2 className="size-4" />} onClick={() => void write(false)}>Write</Button>
            <Button size="sm" variant="ghost" disabled={!design.caption.trim()} onClick={() => void write(true)}>Another version</Button>
          </div>
          {product?.name && <p className="text-[0.72rem] text-ink-soft">Uses the product details in this design ({product.name}).</p>}
        </div>
      </details>
      <HashtagField value={design.hashtags} onChange={(hashtags) => onChange({ hashtags })}
        onSuggest={() => onChange({ hashtags: formatTags(parseTags(`${design.hashtags} ${generateHashtags({ category: gen.category, tone: gen.tone, product }).join(' ')}`).slice(0, Math.max(5, parseTags(design.hashtags).length))) })} />
      <div className="border-t border-cocoa/10 pt-3">
        <span className="label">In your planner</span>
        {plans.length > 0 && (
          <ul className="mb-2 space-y-1 text-[0.82rem]">
            {plans.map((p) => (
              <li key={p.id}><button type="button" className="text-left text-cocoa underline-offset-2 hover:underline" onClick={() => nav(`/planner?edit=${p.id}`)}>
                {p.date ?? 'No date'}{p.time ? ` ${p.time}` : ''} · {PLAN_STATUSES.find((s) => s.id === p.status)?.label}
              </button></li>
            ))}
          </ul>
        )}
        <Button size="sm" variant="outline" icon={<CalendarPlus className="size-4" />} onClick={() => void plan()}>Plan this post</Button>
      </div>
      <CaptionPicker open={picking} onClose={() => setPicking(false)} onPick={async (c) => {
        if (design.caption.trim() && design.caption !== c.text && !(await confirm({ title: 'Replace the caption?', message: `It will be replaced by “${c.title}”.`, confirmLabel: 'Replace' }))) return
        onChange({ caption: c.text, hashtags: c.hashtags || design.hashtags })
      }} />
    </div>
  )
}
