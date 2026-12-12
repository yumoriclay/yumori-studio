import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { db } from '../../db/db'
import { BUILTIN_FONTS } from '../../hooks/useCustomFonts'
import { usePreferences } from '../../hooks/usePreferences'
import { COLOR_ROLES, COLOR_ROLE_LABEL, type ColorRole, type Paint } from '../types'
import { resolveColor } from '../brand'

/** Small labelled control row. */
export function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between"><span className="font-display text-[0.78rem] font-medium text-cocoa-deep">{label}</span>{hint && <span className="text-[0.7rem] text-ink-soft">{hint}</span>}</div>
      {children}
    </div>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-b border-cocoa/10 px-4 py-4 last:border-0">
      <h3 className="eyebrow">{title}</h3>
      {children}
    </section>
  )
}

export function Slider({ value, min, max, step = 1, onChange, onCommit, suffix = '', label }: {
  value: number; min: number; max: number; step?: number; onChange: (v: number) => void; onCommit?: () => void; suffix?: string; label: string
}) {
  return (
    <div className="flex items-center gap-2">
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onCommit} onKeyUp={onCommit}
        className="h-1.5 flex-1 cursor-pointer accent-[#ab706d]" />
      <input type="number" aria-label={`${label} value`} value={Math.round(value * 100) / 100} step={step}
        onChange={(e) => { const v = Number(e.target.value); if (!Number.isNaN(v)) onChange(Math.max(min, Math.min(max, v))) }} onBlur={onCommit}
        className="w-16 rounded-lg border border-cocoa/20 bg-white px-1.5 py-1 text-right text-[0.8rem]" />
      {suffix && <span className="w-4 text-[0.75rem] text-ink-soft">{suffix}</span>}
    </div>
  )
}

export function NumberField({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="flex items-center gap-1.5 rounded-xl border border-cocoa/15 bg-white px-2 py-1">
      <span className="w-4 text-[0.72rem] font-semibold text-ink-soft">{label}</span>
      <input type="number" step={step} value={Math.round(value)} aria-label={label}
        onChange={(e) => { const v = Number(e.target.value); if (!Number.isNaN(v)) onChange(v) }}
        className="w-full min-w-0 bg-transparent text-[0.85rem] focus:outline-none" />
    </label>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-cream p-0.5 ring-1 ring-cocoa/10">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} title={o.title} onClick={() => onChange(o.value)}
          className={`flex flex-1 items-center justify-center gap-1 rounded-[0.6rem] px-2 py-1.5 text-[0.78rem] font-display transition ${value === o.value ? 'bg-white text-cocoa-deep shadow-sm' : 'text-ink-soft hover:text-cocoa-deep'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Brand-aware color picker. Brand swatches keep their role (they follow
 * "Apply brand style"); a custom color is a plain value.
 */
export function ColorPicker({ value, onChange, label = 'Color', allowNone, onNone }: { value: Paint | null; onChange: (p: Paint) => void; label?: string; allowNone?: boolean; onNone?: () => void }) {
  const prefs = usePreferences()
  const style = useLiveQuery(() => (prefs.activeBrandStyleId ? db.brandStyles.get(prefs.activeBrandStyleId) : undefined), [prefs.activeBrandStyleId])
  const extra = (style?.colors ?? []).filter((c) => !COLOR_ROLES.some((r) => resolveColor(style, r) === c.hex))
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${label}: brand colors`}>
        {allowNone && (
          <button type="button" title="None" aria-label="No color" onClick={onNone}
            className={`size-7 rounded-full bg-white ring-1 ring-cocoa/20 [background:linear-gradient(135deg,#fff_45%,#c4544f_46%,#c4544f_54%,#fff_55%)] ${!value ? 'outline-2 outline-offset-2 outline-cocoa' : ''}`} />
        )}
        {COLOR_ROLES.map((r: ColorRole) => {
          const hex = resolveColor(style, r)
          const active = value?.role === r
          return <button key={r} type="button" title={`${COLOR_ROLE_LABEL[r]} (brand)`} aria-label={`${COLOR_ROLE_LABEL[r]} brand color`} aria-pressed={active}
            onClick={() => onChange({ color: hex, role: r })}
            className={`size-7 rounded-full ring-1 ring-cocoa/20 transition hover:scale-110 ${active ? 'outline-2 outline-offset-2 outline-cocoa' : ''}`} style={{ background: hex }} />
        })}
        {extra.map((c) => (
          <button key={c.id} type="button" title={c.name} aria-label={c.name} onClick={() => onChange({ color: c.hex })}
            className={`size-7 rounded-full ring-1 ring-cocoa/20 transition hover:scale-110 ${!value?.role && value?.color === c.hex ? 'outline-2 outline-offset-2 outline-cocoa' : ''}`} style={{ background: c.hex }} />
        ))}
        {['#ffffff', '#000000'].map((hex) => (
          <button key={hex} type="button" title={hex} aria-label={hex === '#ffffff' ? 'White' : 'Black'} onClick={() => onChange({ color: hex })}
            className={`size-7 rounded-full ring-1 ring-cocoa/20 ${!value?.role && value?.color === hex ? 'outline-2 outline-offset-2 outline-cocoa' : ''}`} style={{ background: hex }} />
        ))}
      </div>
      <label className="flex items-center gap-2 text-[0.78rem] text-ink-soft">
        <input type="color" aria-label={`Custom ${label.toLowerCase()}`} value={value?.color?.startsWith('#') && value.color.length === 7 ? value.color : '#ab706d'}
          onChange={(e) => onChange({ color: e.target.value })} className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent" />
        Custom {value?.role ? <span className="ml-auto rounded-full bg-petal px-2 text-[0.68rem] text-cocoa-deep">brand: {COLOR_ROLE_LABEL[value.role]}</span> : value && <span className="ml-auto font-mono uppercase">{value.color}</span>}
      </label>
    </div>
  )
}

export function useFontOptions() {
  const custom = useLiveQuery(() => db.fonts.toArray(), []) ?? []
  return [
    ...BUILTIN_FONTS.map((f) => ({ family: f.family, label: f.label })),
    ...custom.map((f) => ({ family: f.family, label: f.family })),
  ]
}
