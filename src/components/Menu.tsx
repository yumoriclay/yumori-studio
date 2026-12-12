import { MoreVertical } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface MenuItem {
  label: string
  icon?: ReactNode
  onSelect: () => void
  danger?: boolean
  hidden?: boolean
}

const PHONE = '(max-width: 639px)'

/**
 * Small "⋯" actions menu. Closes on outside tap / Escape.
 * On phones it opens as a sheet from the bottom of the screen (above the tab bar),
 * on larger screens as a dropdown that flips upward and scrolls when space runs out.
 */
export function Menu({ items, label = 'More actions', className = '' }: { items: MenuItem[]; label?: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number; maxH: number } | null>(null)
  const phone = typeof window !== 'undefined' && window.matchMedia(PHONE).matches

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!btn.current?.contains(t) && !panel.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    const close = () => setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    if (!phone) window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true)
    }
  }, [open, phone])

  // Desktop dropdown: open below the button, or above it when there is more room there.
  useLayoutEffect(() => {
    if (!open || phone || !btn.current) return
    const r = btn.current.getBoundingClientRect()
    const below = window.innerHeight - r.bottom - 12
    const above = r.top - 12
    const right = Math.max(8, window.innerWidth - r.right)
    const want = panel.current?.scrollHeight ?? 320
    setPos(below >= want || below >= above ? { top: r.bottom + 6, right, maxH: below } : { bottom: window.innerHeight - r.top + 6, right, maxH: above })
  }, [open, phone])

  const list = items.filter((i) => !i.hidden).map((i) => (
    <button key={i.label} role="menuitem" type="button"
      onClick={(e) => { e.stopPropagation(); setOpen(false); i.onSelect() }}
      className={`flex w-full items-center gap-3 text-left hover:bg-petal/70 active:bg-petal ${phone ? 'px-5 py-2.5 text-[0.98rem]' : 'px-3.5 py-2 text-[0.9rem]'} ${i.danger ? 'text-danger' : 'text-ink'}`}>
      {i.icon}{i.label}
    </button>
  ))

  return (
    <div className={className || 'relative'}>
      <button ref={btn} type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o) }}
        className="grid size-9 place-items-center rounded-full bg-paper/95 text-cocoa-deep shadow-soft ring-1 ring-cocoa/10 hover:bg-white">
        <MoreVertical className="size-4" />
      </button>
      {open && createPortal(
        phone ? (
          <div className="fade-in fixed inset-0 z-[60] flex items-end bg-ink/30" onClick={(e) => { e.stopPropagation(); setOpen(false) }}>
            <div ref={panel} role="menu" aria-label={label} onClick={(e) => e.stopPropagation()}
              className="sheet-up max-h-[88dvh] w-full overflow-y-auto overscroll-contain rounded-t-[1.75rem] bg-paper pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 shadow-lift">
              <div className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-cocoa/20" aria-hidden />
              {list}
              <button type="button" onClick={() => setOpen(false)} className="mx-4 mt-1.5 w-[calc(100%-2rem)] rounded-full bg-cream py-2.5 font-display text-cocoa-deep">Cancel</button>
            </div>
          </div>
        ) : (
          <div ref={panel} role="menu" aria-label={label}
            style={pos ? { top: pos.top, bottom: pos.bottom, right: pos.right, maxHeight: pos.maxH } : { visibility: 'hidden' }}
            className="pop-in fixed z-[60] min-w-48 overflow-y-auto rounded-2xl bg-paper py-1.5 shadow-lift ring-1 ring-cocoa/10">
            {list}
          </div>
        ),
        document.body,
      )}
    </div>
  )
}
