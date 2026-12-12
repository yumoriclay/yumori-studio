import { Loader2, Search, X } from 'lucide-react'
import {
  cloneElement, isValidElement, useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode,
} from 'react'
import { decorSvg, type DecorId } from '../brand/decor'
import type { ID } from '../db/types'
import { useMediaUrl } from '../hooks/useMediaUrl'

/* ───────────── Buttons ───────────── */

type Variant = 'primary' | 'soft' | 'ghost' | 'danger' | 'outline'
const VARIANT: Record<Variant, string> = {
  primary: 'bg-cocoa text-white shadow-stamp hover:bg-cocoa-deep active:translate-y-px active:shadow-none',
  soft: 'bg-petal text-cocoa-deep hover:bg-blush/70',
  outline: 'bg-paper text-cocoa-deep ring-1 ring-cocoa/25 hover:bg-white hover:ring-cocoa/45',
  ghost: 'text-cocoa-deep hover:bg-petal/70',
  danger: 'bg-danger text-white hover:bg-[#a9433f]',
}

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md'
  icon?: ReactNode
  loading?: boolean
}

export function Button({ variant = 'primary', size = 'md', icon, loading, className = '', children, disabled, ...rest }: BtnProps) {
  const sz = size === 'sm' ? 'h-9 px-3.5 text-[0.85rem] gap-1.5' : 'h-11 px-5 text-[0.95rem] gap-2'
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-display font-medium transition duration-200 disabled:opacity-50 ${sz} ${VARIANT[variant]} ${className}`}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  )
}

export function IconButton({ label, className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full text-cocoa-deep transition hover:bg-petal/80 disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  )
}

/* ───────────── Decor & media ───────────── */

export function Decor({ id, fill, className }: { id: DecorId; fill?: string; className?: string }) {
  // Respect a display class passed in (e.g. "hidden sm:block"); default to inline-block.
  const display = /(^|\s)(hidden|block|inline-block|flex)(\s|$)/.test(className ?? '') ? '' : 'inline-block'
  return <span aria-hidden className={`pointer-events-none ${display} [&>svg]:size-full ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: decorSvg(id, fill) }} />
}

export function MediaImage({
  id, variant = 'thumb', alt = '', className = '', fit = 'cover',
}: { id: ID | null | undefined; variant?: 'thumb' | 'full'; alt?: string; className?: string; fit?: 'cover' | 'contain' }) {
  const url = useMediaUrl(id, variant)
  if (url === undefined) return <div className={`skeleton ${className}`} />
  if (!url) {
    return (
      <div className={`grid place-items-center bg-petal/60 ${className}`}>
        <Decor id="mushroom" className="size-1/3 max-h-16 max-w-16 opacity-70" />
      </div>
    )
  }
  return <img src={url} alt={alt} loading="lazy" decoding="async" draggable={false} className={`${fit === 'cover' ? 'object-cover' : 'object-contain'} ${className}`} />
}

/* ───────────── Layout bits ───────────── */

export function PageHeader({ eyebrow, title, subtitle, actions, decor = 'sparkle' }: {
  eyebrow?: string; title: string; subtitle?: string; actions?: ReactNode; decor?: DecorId
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="relative">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h1 className="text-[1.75rem] font-semibold leading-tight sm:text-[2.1rem]">
          {title}
          <Decor id={decor} className="ml-2 inline-block size-6 -translate-y-3 sm:size-7" />
        </h1>
        {subtitle && <p className="mt-1 max-w-xl text-ink-soft">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function EmptyState({ decor = 'mushroom', title, children, action }: {
  decor?: DecorId; title: string; children?: ReactNode; action?: ReactNode
}) {
  return (
    <div className="card grid-paper flex flex-col items-center px-6 py-12 text-center">
      <div className="relative mb-3">
        <Decor id={decor} className="size-16" />
        <Decor id="sparkle" className="absolute -right-4 -top-2 size-5" />
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      {children && <div className="mt-1 max-w-md text-[0.93rem] text-ink-soft">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className = '' }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string
}) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{placeholder}</span>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-cocoa/70" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="field rounded-full pl-10 pr-9" />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-cocoa hover:bg-petal">
          <X className="size-3.5" />
        </button>
      )}
    </label>
  )
}

export function Chip({ active, onClick, children, count }: { active?: boolean; onClick?: () => void; children: ReactNode; count?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 font-display text-[0.85rem] transition ${
        active ? 'bg-cocoa text-white shadow-stamp' : 'bg-paper text-cocoa-deep ring-1 ring-cocoa/15 hover:bg-petal/70'
      }`}
    >
      {children}
      {count !== undefined && <span className={`rounded-full px-1.5 text-[0.72rem] ${active ? 'bg-white/25' : 'bg-petal'}`}>{count}</span>}
    </button>
  )
}

const FORM_TAGS = new Set(['input', 'textarea', 'select'])

export function Field({ label, hint, children, className = '' }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  const auto = useId()
  // A single input/textarea/select child is tied to the label so it has an accessible name.
  const single = isValidElement<{ id?: string }>(children) && typeof children.type === 'string' && FORM_TAGS.has(children.type) ? children : null
  const id = single ? (single.props.id ?? auto) : undefined
  return (
    <div className={className}>
      {single ? <label className="label" htmlFor={id}>{label}</label> : <span className="label">{label}</span>}
      {single ? cloneElement(single, { id }) : children}
      {hint && <p className="mt-1 text-[0.78rem] text-ink-soft/80">{hint}</p>}
    </div>
  )
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100)
  return (
    <div>
      {label && <div className="mb-1 flex justify-between text-[0.8rem] text-ink-soft"><span>{label}</span><span>{pct}%</span></div>}
      <div className="h-2.5 overflow-hidden rounded-full bg-petal" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-cocoa transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/* ───────────── Modal ───────────── */

/** Open modals, innermost last: Escape closes only the top one. */
const modalStack: string[] = []

export function Modal({ open, onClose, title, children, footer, size = 'md' }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    modalStack.push(titleId)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && modalStack.at(-1) === titleId) onClose() }
    document.addEventListener('keydown', onKey)
    const t = setTimeout(() => (panel.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panel.current?.querySelector<HTMLElement>('input, textarea, select, button'))?.focus(), 30)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      modalStack.splice(modalStack.indexOf(titleId), 1)
      document.removeEventListener('keydown', onKey)
      clearTimeout(t)
      document.body.style.overflow = overflow
      prev?.focus?.()
    }
  }, [open, onClose, titleId])
  if (!open) return null
  const w = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl' }[size]
  return (
    <div className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-ink/30 backdrop-blur-[2px] sm:items-center sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={`pop-in flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[2rem] bg-paper shadow-lift sm:rounded-[2rem] ${w}`}>
        <div className="flex items-center justify-between gap-3 border-b border-cocoa/10 px-5 py-3.5 sm:px-6">
          <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
          <IconButton label="Close" onClick={onClose}><X className="size-5" /></IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <div className="safe-bottom flex flex-wrap justify-end gap-2 border-t border-cocoa/10 bg-cream/60 px-5 py-3 sm:px-6">{footer}</div>}
      </div>
    </div>
  )
}
