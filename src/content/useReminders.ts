import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../components/feedback'
import { db } from '../db/db'
import { dueReminders, reminderKey } from './store'
import { PLAN_TYPES } from './types'

export const notificationsSupported = () => typeof window !== 'undefined' && 'Notification' in window

export async function requestNotifications(): Promise<NotificationPermission> {
  if (!notificationsSupported()) return 'denied'
  try { return await Notification.requestPermission() } catch { return Notification.permission }
}

/**
 * Checks planned posts every 30 s while the app is open and shows due reminders
 * (an in-app message, plus a system notification when allowed).
 * Browsers can't wake a closed web app on a schedule without a push server,
 * so for reminders while the app is closed people add the plan to their calendar (.ics).
 */
export function useReminders() {
  const toast = useToast()
  const nav = useNavigate()
  useEffect(() => {
    let stop = false
    const check = async () => {
      const plans = await db.plans.where('date').above('').toArray()
      for (const p of dueReminders(plans)) {
        if (stop) return
        await db.plans.update(p.id, { remindedFor: reminderKey(p) })
        const type = PLAN_TYPES.find((t) => t.id === p.type)?.label ?? 'Post'
        const msg = `⏰ ${type}: “${p.title || 'Untitled post'}”${p.time ? ` at ${p.time}` : ' today'}`
        toast(msg)
        if (notificationsSupported() && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
          try {
            const n = new Notification('YUMORI STUDIO reminder', { body: msg.slice(2), icon: '/brand/logo-circle.webp', tag: p.id })
            n.onclick = () => { window.focus(); nav(`/planner?edit=${p.id}`); n.close() }
          } catch { /* some mobile browsers only allow notifications from a service worker */ }
        }
      }
    }
    void check()
    const id = setInterval(() => void check(), 30_000)
    const onVis = () => { if (document.visibilityState === 'visible') void check() }
    document.addEventListener('visibilitychange', onVis)
    return () => { stop = true; clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [toast, nav])
}
