import { MoreVertical } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

export interface MenuItem {
  label: string
  icon?: ReactNode
  onSelect: () => void
  danger?: boolean
  hidden?: boolean
}

/** Small "⋯" actions menu. Closes on outside click / Escape. */
export function Menu({ items, label = 'More actions', className = '' }: { items: MenuItem[]; label?: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  return (
    <div ref={ref} className={className || 'relative'}>
      <button type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o) }}
        className="grid size-9 place-items-center rounded-full bg-paper/90 text-cocoa-deep shadow-soft ring-1 ring-cocoa/10 backdrop-blur hover:bg-white">
        <MoreVertical className="size-4" />
      </button>
      {open && (
        <div role="menu" className="pop-in absolute right-0 top-10 z-20 min-w-44 overflow-hidden rounded-2xl bg-paper py-1.5 shadow-lift ring-1 ring-cocoa/10">
          {items.filter((i) => !i.hidden).map((i) => (
            <button key={i.label} role="menuitem" type="button"
              onClick={(e) => { e.stopPropagation(); setOpen(false); i.onSelect() }}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[0.9rem] hover:bg-petal/70 ${i.danger ? 'text-danger' : 'text-ink'}`}>
              {i.icon}{i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
