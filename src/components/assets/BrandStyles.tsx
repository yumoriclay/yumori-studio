import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, Plus, Trash2, Type, Upload, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { db, uid } from '../../db/db'
import type { BrandColor, BrandFonts, BrandStyle, ID } from '../../db/types'
import { BUILTIN_FONTS } from '../../hooks/useCustomFonts'
import { updatePreferences, usePreferences } from '../../hooks/usePreferences'
import { addFontFile, releaseMedia } from '../../lib/media'
import { useConfirm, useToast } from '../feedback'
import { Button, Field, IconButton, MediaImage, Modal } from '../ui'
import { resolveColor } from '../../design/brand'
import { COLOR_ROLES, COLOR_ROLE_LABEL, type ColorRole } from '../../design/types'

const FONT_ROLES: { key: keyof BrandFonts; label: string; sample: string }[] = [
  { key: 'heading', label: 'Heading', sample: 'New Arrival!' },
  { key: 'body', label: 'Body', sample: 'Handmade with love, one tiny piece at a time.' },
  { key: 'accent', label: 'Accent', sample: 'little things, made with love' },
]

export function BrandStyles() {
  const styles = useLiveQuery(() => db.brandStyles.toArray(), [])
  const prefs = usePreferences()
  const [selected, setSelected] = useState<ID | null>(null)
  const confirm = useConfirm()
  const toast = useToast()
  const current = styles?.find((s) => s.id === (selected ?? prefs.activeBrandStyleId)) ?? styles?.[0]

  async function duplicate(s: BrandStyle) {
    const now = Date.now()
    const copy = { ...structuredClone(s), id: uid(), name: `${s.name} (copy)`, createdAt: now, updatedAt: now }
    const ids = new Map(copy.colors.map((c) => [c.id, uid()]))
    copy.colors = copy.colors.map((c) => ({ ...c, id: ids.get(c.id)! }))
    copy.roles = Object.fromEntries(Object.entries(copy.roles ?? {}).map(([r, id]) => [r, id && ids.get(id)]))
    await db.brandStyles.add(copy)
    setSelected(copy.id)
    toast('Brand style duplicated')
  }

  async function remove(s: BrandStyle) {
    if (!(await confirm({ title: `Delete "${s.name}"?`, message: 'Existing designs keep the colors and fonts they already use.', confirmLabel: 'Delete style', danger: true }))) return
    await db.brandStyles.delete(s.id)
    setSelected(null)
    if (prefs.activeBrandStyleId === s.id) {
      const other = styles?.find((x) => x.id !== s.id)
      await updatePreferences({ activeBrandStyleId: other?.id ?? null })
    }
  }

  if (!styles) return <div className="skeleton h-80 rounded-3xl" />

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
      <aside>
        <p className="eyebrow mb-2">Brand styles</p>
        <ul className="space-y-2">
          {styles.map((s) => (
            <li key={s.id}>
              <button onClick={() => setSelected(s.id)}
                className={`w-full rounded-2xl p-3 text-left transition ${current?.id === s.id ? 'bg-paper shadow-soft ring-2 ring-cocoa/40' : 'bg-paper/60 ring-1 ring-cocoa/10 hover:bg-paper'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-display text-[0.95rem] text-cocoa-deep">{s.name}</span>
                  {prefs.activeBrandStyleId === s.id && <span className="shrink-0 rounded-full bg-cocoa px-2 py-0.5 text-[0.65rem] text-white">Active</span>}
                </div>
                <div className="mt-2 flex -space-x-1">
                  {s.colors.slice(0, 9).map((c) => <span key={c.id} className="size-5 rounded-full ring-2 ring-paper" style={{ background: c.hex }} />)}
                </div>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[0.78rem] leading-relaxed text-ink-soft">
          The <b>active</b> style is what new designs use. Designs save their own copy of colors and fonts, so changing a style never alters work you've already made.
        </p>
      </aside>
      {current && <StyleEditor key={current.id} style={current} active={prefs.activeBrandStyleId === current.id}
        canDelete={styles.length > 1} onDuplicate={() => duplicate(current)} onDelete={() => remove(current)} />}
    </div>
  )
}

function StyleEditor({ style, active, canDelete, onDuplicate, onDelete }: {
  style: BrandStyle; active: boolean; canDelete: boolean; onDuplicate: () => void; onDelete: () => void
}) {
  const toast = useToast()
  const confirm = useConfirm()
  const customFonts = useLiveQuery(() => db.fonts.toArray(), []) ?? []
  const logos = useLiveQuery(() => db.assets.where('kind').anyOf('logo', 'mascot').toArray(), []) ?? []
  const watermarks = useLiveQuery(() => db.assets.where('kind').anyOf('watermark', 'logo').toArray(), []) ?? []
  const [colorEdit, setColorEdit] = useState<BrandColor | null>(null)
  const [fontUpload, setFontUpload] = useState<{ file: File; family: string } | null>(null)
  const fontInput = useRef<HTMLInputElement>(null)

  const update = (patch: Partial<BrandStyle>) => db.brandStyles.update(style.id, { ...patch, updatedAt: Date.now() })
  const fontOptions = [...BUILTIN_FONTS.map((f) => ({ family: f.family, label: f.label })), ...customFonts.map((f) => ({ family: f.family, label: `${f.family} (uploaded)` }))]

  async function saveColor() {
    if (!colorEdit) return
    const hex = colorEdit.hex.trim()
    if (!/^#[0-9a-f]{6}$/i.test(hex)) { toast('Use a 6-digit hex color like #f8bbb9', 'error'); return }
    const exists = style.colors.some((c) => c.id === colorEdit.id)
    const c = { ...colorEdit, hex: hex.toLowerCase(), name: colorEdit.name.trim() || hex }
    await update({ colors: exists ? style.colors.map((x) => (x.id === c.id ? c : x)) : [...style.colors, c] })
    setColorEdit(null)
  }

  async function uploadFont() {
    if (!fontUpload) return
    const family = fontUpload.family.trim()
    if (!family) return
    if (fontOptions.some((f) => f.family.toLowerCase() === family.toLowerCase())) { toast('A font with that name already exists', 'error'); return }
    try {
      const face = new FontFace(family, await fontUpload.file.arrayBuffer())
      await face.load() // validates the file before storing it
      const mediaId = await addFontFile(fontUpload.file)
      await db.fonts.add({ id: uid(), family, mediaId, createdAt: Date.now() })
      document.fonts.add(face)
      toast(`Font "${family}" added`)
      setFontUpload(null)
    } catch (e) {
      toast(e instanceof Error && e.message.includes('not a font') ? e.message : 'This font file could not be read.', 'error')
    }
  }

  async function removeFont(id: ID, family: string, mediaId: ID) {
    const usedBy = (await db.brandStyles.toArray()).filter((s) => Object.values(s.fonts).includes(family))
    const ok = await confirm({
      title: `Remove font "${family}"?`,
      message: usedBy.length ? `It is used by ${usedBy.map((s) => `"${s.name}"`).join(', ')}; those roles will switch back to the YUMORI default fonts.` : 'It is not used by any brand style.',
      confirmLabel: 'Remove font', danger: true,
    })
    if (!ok) return
    for (const s of usedBy) {
      const fonts = { ...s.fonts }
      if (fonts.heading === family) fonts.heading = 'Fredoka Variable'
      if (fonts.body === family) fonts.body = 'Nunito Variable'
      if (fonts.accent === family) fonts.accent = 'Caveat Variable'
      await db.brandStyles.update(s.id, { fonts })
    }
    await db.fonts.delete(id)
    await releaseMedia([mediaId])
  }

  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-end gap-3 p-4 sm:p-5">
        <Field label="Style name" className="min-w-48 flex-1">
          <input className="field" defaultValue={style.name} onBlur={(e) => e.target.value.trim() && e.target.value !== style.name && update({ name: e.target.value.trim() })} />
        </Field>
        {active ? <span className="flex h-11 items-center gap-1.5 rounded-full bg-mint px-4 font-display text-[0.9rem] text-[#4d6b44]"><Check className="size-4" />Active style</span>
          : <Button variant="soft" onClick={() => updatePreferences({ activeBrandStyleId: style.id }).then(() => toast('Active brand style changed'))}>Make active</Button>}
        <Button variant="outline" icon={<Copy className="size-4" />} onClick={onDuplicate}>Duplicate</Button>
        {canDelete && <IconButton label="Delete style" onClick={onDelete} className="text-danger"><Trash2 className="size-5" /></IconButton>}
      </div>

      <section className="card p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Colors</h3>
          <Button size="sm" variant="soft" icon={<Plus className="size-4" />} onClick={() => setColorEdit({ id: uid(), name: '', hex: '#f8bbb9' })}>Add color</Button>
        </div>
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">
          {style.colors.map((c) => (
            <li key={c.id}>
              <button onClick={() => setColorEdit(c)} className="group w-full text-left">
                <span className="block h-16 rounded-2xl ring-1 ring-cocoa/15 transition group-hover:-translate-y-0.5 group-hover:shadow-soft" style={{ background: c.hex }} />
                <span className="mt-1.5 block truncate font-display text-[0.85rem] text-cocoa-deep">{c.name}</span>
                <span className="block font-mono text-[0.72rem] uppercase text-ink-soft">{c.hex}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-4 sm:p-5">
        <h3 className="text-lg font-semibold">Template color roles</h3>
        <p className="mb-3 mt-0.5 text-[0.82rem] text-ink-soft">Brand-aware templates paint each part with a role. Choose which of your colors plays each role. New designs pick this up; existing designs change only when you press “Apply current brand style” in the editor.</p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {COLOR_ROLES.map((r: ColorRole) => (
            <label key={r} className="flex items-center gap-2.5 rounded-2xl bg-cream px-3 py-2 ring-1 ring-cocoa/10">
              <span className="size-7 shrink-0 rounded-full ring-1 ring-cocoa/20" style={{ background: resolveColor(style, r) }} />
              <span className="min-w-0 flex-1 text-[0.82rem]">{COLOR_ROLE_LABEL[r]}</span>
              <select aria-label={`${COLOR_ROLE_LABEL[r]} color`} className="max-w-[9rem] rounded-lg border border-cocoa/20 bg-white px-1.5 py-1 text-[0.8rem]"
                value={style.roles?.[r] ?? ''} onChange={(e) => update({ roles: { ...style.roles, [r]: e.target.value || undefined } })}>
                <option value="">Automatic</option>
                {style.colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          ))}
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">Fonts</h3>
          <Button size="sm" variant="soft" icon={<Upload className="size-4" />} onClick={() => fontInput.current?.click()}>Upload font</Button>
          <input ref={fontInput} type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (f) setFontUpload({ file: f, family: f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') })
          }} />
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {FONT_ROLES.map((r) => (
            <div key={r.key} className="rounded-2xl bg-cream p-3.5 ring-1 ring-cocoa/10">
              <label className="label" htmlFor={`font-${r.key}`}>{r.label}</label>
              <select id={`font-${r.key}`} className="field" value={style.fonts[r.key]} onChange={(e) => update({ fonts: { ...style.fonts, [r.key]: e.target.value } })}>
                {fontOptions.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
              </select>
              <p className="mt-3 text-[1.35rem] leading-tight text-cocoa-deep" style={{ fontFamily: `"${style.fonts[r.key]}"` }}>{r.sample}</p>
            </div>
          ))}
        </div>
        {customFonts.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {customFonts.map((f) => (
              <li key={f.id} className="flex items-center gap-1.5 rounded-full bg-lavender-light py-1 pl-3 pr-1 text-[0.85rem]">
                <Type className="size-3.5 text-cocoa" /><span style={{ fontFamily: `"${f.family}"` }}>{f.family}</span>
                <button aria-label={`Remove font ${f.family}`} onClick={() => removeFont(f.id, f.family, f.mediaId)} className="rounded-full p-1 text-ink-soft hover:bg-white hover:text-danger"><X className="size-3.5" /></button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[0.78rem] text-ink-soft">Only upload fonts you own or that are licensed for commercial use.</p>
      </section>

      <section className="card grid gap-5 p-4 sm:grid-cols-2 sm:p-5">
        <AssetPick title="Logo" hint="Placed automatically by brand-aware templates" options={logos} value={style.logoAssetId} onChange={(id) => update({ logoAssetId: id })} />
        <AssetPick title="Watermark" hint="Used by the watermark option on exports" options={watermarks} value={style.watermarkAssetId} onChange={(id) => update({ watermarkAssetId: id })} />
      </section>

      <Modal open={!!colorEdit} onClose={() => setColorEdit(null)} title={style.colors.some((c) => c.id === colorEdit?.id) ? 'Edit color' : 'Add color'} size="sm"
        footer={<>
          {style.colors.some((c) => c.id === colorEdit?.id) && (
            <Button variant="ghost" className="mr-auto text-danger" onClick={async () => { await update({ colors: style.colors.filter((c) => c.id !== colorEdit!.id) }); setColorEdit(null) }}>Remove</Button>
          )}
          <Button variant="ghost" onClick={() => setColorEdit(null)}>Cancel</Button>
          <Button onClick={saveColor}>Save</Button>
        </>}>
        {colorEdit && (
          <div className="flex gap-4">
            <input type="color" aria-label="Pick color" value={/^#[0-9a-f]{6}$/i.test(colorEdit.hex) ? colorEdit.hex : '#000000'} onChange={(e) => setColorEdit({ ...colorEdit, hex: e.target.value })}
              className="h-28 w-24 shrink-0 cursor-pointer rounded-2xl border-0 bg-transparent" />
            <div className="flex-1 space-y-3">
              <Field label="Name"><input className="field" value={colorEdit.name} onChange={(e) => setColorEdit({ ...colorEdit, name: e.target.value })} placeholder="e.g. Strawberry Milk" /></Field>
              <Field label="Hex"><input className="field font-mono" value={colorEdit.hex} onChange={(e) => setColorEdit({ ...colorEdit, hex: e.target.value })} /></Field>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!fontUpload} onClose={() => setFontUpload(null)} title="Add font" size="sm"
        footer={<><Button variant="ghost" onClick={() => setFontUpload(null)}>Cancel</Button><Button onClick={uploadFont} disabled={!fontUpload?.family.trim()}>Add font</Button></>}>
        {fontUpload && (
          <Field label="Font name" hint={fontUpload.file.name}>
            <input className="field" value={fontUpload.family} onChange={(e) => setFontUpload({ ...fontUpload, family: e.target.value })} />
          </Field>
        )}
      </Modal>
    </div>
  )
}

function AssetPick({ title, hint, options, value, onChange }: {
  title: string; hint: string; options: { id: ID; mediaId: ID; name: string }[]; value: ID | null; onChange: (id: ID | null) => void
}) {
  return (
    <div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mb-2 text-[0.8rem] text-ink-soft">{hint}</p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => onChange(null)} aria-pressed={value === null}
          className={`grid size-20 shrink-0 place-items-center rounded-2xl text-[0.75rem] text-ink-soft ${value === null ? 'ring-2 ring-cocoa' : 'ring-1 ring-cocoa/15'}`}>None</button>
        {options.map((o) => (
          <button key={o.id} onClick={() => onChange(o.id)} aria-pressed={value === o.id} title={o.name}
            className={`checker size-20 shrink-0 overflow-hidden rounded-2xl p-1.5 ${value === o.id ? 'ring-2 ring-cocoa' : 'ring-1 ring-cocoa/15'}`}>
            <MediaImage id={o.mediaId} fit="contain" alt={o.name} className="size-full" />
          </button>
        ))}
      </div>
    </div>
  )
}
