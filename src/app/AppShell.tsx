import { Lock, MoreHorizontal } from 'lucide-react'
import { lockNow } from '../auth/auth'
import { useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Decor, Modal } from '../components/ui'
import { READY_NAV } from './nav'

function Brand({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img src="/brand/logo-circle.webp" alt="" width={compact ? 40 : 52} height={compact ? 40 : 52}
        className={`${compact ? 'size-10' : 'size-13'} shrink-0 drop-shadow-sm`} />
      <div className="leading-none">
        <p className={`font-display font-semibold tracking-[0.06em] text-cocoa-deep ${compact ? 'text-[1.02rem]' : 'text-[1.15rem]'}`}>
          YUMORI <span className="text-rose">STUDIO</span>
        </p>
        <p className={`font-hand text-cocoa ${compact ? 'text-[0.95rem]' : 'mt-0.5 text-[1.08rem]'}`}>Your Little Creative Space.</p>
      </div>
    </div>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const loc = useLocation()
  const [more, setMore] = useState(false)
  // Bottom bar holds at most 5 slots; overflow goes to a "More" sheet.
  const needsMore = READY_NAV.length > 5
  const bottom = needsMore ? READY_NAV.filter((n) => n.primaryMobile).slice(0, 4) : READY_NAV
  const overflow = needsMore ? READY_NAV.filter((n) => !bottom.includes(n)) : []
  const overflowActive = overflow.some((n) => isActive(n.path, loc.pathname))

  return (
    <div className="min-h-dvh lg:pl-[17rem]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[17rem] flex-col border-r border-cocoa/10 bg-paper/80 backdrop-blur lg:flex">
        <div className="px-5 pb-4 pt-6"><Brand /></div>
        <div className="stitch mx-5" />
        <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {READY_NAV.map((n) => (
            <NavLink key={n.path} to={n.path} end={n.path === '/'}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5 font-display text-[0.97rem] transition ${
                  isActive ? 'bg-petal text-cocoa-deep shadow-[inset_0_0_0_1.5px_rgb(171_112_109/0.25)]' : 'text-ink-soft hover:bg-petal/50 hover:text-cocoa-deep'
                }`}>
              {({ isActive }) => (<>
                <n.icon className={`size-[1.15rem] ${isActive ? 'text-cocoa' : 'text-cocoa/60 group-hover:text-cocoa'}`} strokeWidth={2.2} />
                <span>{n.label}</span>
                {isActive && <Decor id="heart" className="ml-auto size-4" />}
              </>)}
            </NavLink>
          ))}
        </nav>
        <button type="button" onClick={lockNow} className="mx-3 mb-3 flex items-center gap-3 rounded-2xl px-3.5 py-2.5 font-display text-[0.92rem] text-ink-soft hover:bg-petal/50 hover:text-cocoa-deep">
          <Lock className="size-[1.05rem] text-cocoa/60" strokeWidth={2.2} />Lock studio
        </button>
        <div className="relative mx-4 mb-5 overflow-hidden rounded-3xl bg-lavender-light px-4 pb-3 pt-4">
          <span className="washi -top-1 left-6 bg-blush" />
          <p className="font-hand text-[1.15rem] leading-tight text-cocoa-deep">Little things, made with love.</p>
          <img src="/brand/mascot.webp" alt="" className="ml-auto mt-1 h-12 w-auto" />
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 border-b border-cocoa/10 bg-cream px-4 py-2.5 lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <Brand compact />
          <button type="button" onClick={lockNow} aria-label="Lock studio" title="Lock studio"
            className="grid size-10 place-items-center rounded-full text-cocoa hover:bg-petal"><Lock className="size-5" /></button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[84rem] px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-9">{children}</main>

      {/* Mobile bottom navigation */}
      <nav aria-label="Main" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-cocoa/10 bg-paper lg:hidden">
        <div className="mx-auto flex max-w-lg justify-around px-2 pt-1.5">
          {bottom.map((n) => (
            <NavLink key={n.path} to={n.path} end={n.path === '/'}
              className={({ isActive }) => `flex min-w-16 flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 font-display text-[0.7rem] ${isActive ? 'text-cocoa-deep' : 'text-ink-soft/70'}`}>
              {({ isActive }) => (<>
                <span className={`grid h-8 w-12 place-items-center rounded-full transition ${isActive ? 'bg-petal' : ''}`}>
                  <n.icon className="size-5" strokeWidth={isActive ? 2.4 : 2} />
                </span>
                {n.label.split(' ')[0]}
              </>)}
            </NavLink>
          ))}
          {overflow.length > 0 && (
            <button onClick={() => setMore(true)} className={`flex min-w-16 flex-col items-center gap-0.5 px-2 py-1.5 font-display text-[0.7rem] ${overflowActive ? 'text-cocoa-deep' : 'text-ink-soft/70'}`}>
              <span className={`grid h-8 w-12 place-items-center rounded-full ${overflowActive ? 'bg-petal' : ''}`}><MoreHorizontal className="size-5" /></span>
              More
            </button>
          )}
        </div>
      </nav>
      <Modal open={more} onClose={() => setMore(false)} title="More" size="sm">
        <div className="grid grid-cols-2 gap-2">
          {overflow.map((n) => (
            <NavLink key={n.path} to={n.path} onClick={() => setMore(false)}
              className="flex items-center gap-2.5 rounded-2xl bg-cream px-3.5 py-3 font-display text-cocoa-deep ring-1 ring-cocoa/10">
              <n.icon className="size-5 text-cocoa" />{n.label}
            </NavLink>
          ))}
        </div>
      </Modal>
    </div>
  )
}

function isActive(path: string, current: string) {
  return path === '/' ? current === '/' : current.startsWith(path)
}
