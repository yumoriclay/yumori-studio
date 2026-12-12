import { useEffect, useRef, useState, type ReactNode } from 'react'
import { getAuth, isUnlockedSession, lockNow } from './auth'
import { LockScreen } from './LockScreen'

/**
 * Nothing of the studio is rendered until the owner signs in. Locks again when the
 * tab/app is closed, on "Lock now", or after the chosen minutes without activity.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'setup' | 'locked' | 'open'>('checking')
  const lastActive = useRef(Date.now())

  useEffect(() => {
    void getAuth().then((a) => setState(!a ? 'setup' : isUnlockedSession() ? 'open' : 'locked'))
    const onLock = () => setState('locked')
    window.addEventListener('yumori-lock', onLock)
    return () => window.removeEventListener('yumori-lock', onLock)
  }, [])

  // Auto-lock after inactivity (also counts time while the app was in the background).
  useEffect(() => {
    if (state !== 'open') return
    lastActive.current = Date.now()
    const touch = () => { lastActive.current = Date.now() }
    const check = async () => {
      const a = await getAuth()
      const mins = a?.autoLockMinutes ?? 0
      if (mins > 0 && Date.now() - lastActive.current > mins * 60_000) lockNow()
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void check() }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    document.addEventListener('visibilitychange', onVisible)
    const t = window.setInterval(() => void check(), 30_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch))
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(t)
    }
  }, [state])

  if (state === 'checking') return null
  if (state !== 'open') return <LockScreen hasAccount={state === 'locked'} onUnlock={() => setState('open')} />
  return <>{children}</>
}
