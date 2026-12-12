import { useEffect, useState, type ReactNode } from 'react'

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="space-y-2.5 border-b border-cocoa/10 px-4 py-4 last:border-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="eyebrow">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Labelled range slider with a value readout. */
export function Slider({ label, value, min, max, step = 0.01, onChange, format = (v) => String(v), disabled }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string; disabled?: boolean
}) {
  return (
    <label className={`block ${disabled ? 'opacity-50' : ''}`}>
      <span className="mb-1 flex justify-between text-[0.8rem] text-ink-soft"><span>{label}</span><span className="tabular-nums text-cocoa-deep">{format(value)}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#ab706d]" />
    </label>
  )
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div>
      <span className="mb-1 block text-[0.8rem] text-ink-soft">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={String(o.id)} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
            className={`rounded-full px-3 py-1.5 text-[0.8rem] ring-1 transition ${value === o.id ? 'bg-cocoa text-white ring-cocoa' : 'bg-cream text-cocoa-deep ring-cocoa/15 hover:bg-petal'}`}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[0.8rem] text-ink-soft">{label}</span>
      <select className="field" aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  )
}

export const secs = (v: number) => `${v.toFixed(1)} s`

/** True on screens wide enough for the side panel layout. */
export function useWide(query = '(min-width: 768px)') {
  const [wide, setWide] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches)
  useEffect(() => {
    const m = matchMedia(query)
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return wide
}
