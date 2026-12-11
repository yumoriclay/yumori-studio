import { useEffect, useState } from 'react'
import { db } from '../db/db'
import type { ID } from '../db/types'

/**
 * Object URLs for stored media, shared and reference-counted so a photo shown
 * in ten places is decoded once, and released when no component uses it.
 * Media records are immutable, so a URL never goes stale.
 */
const cache = new Map<string, { url: Promise<string | null>; refs: number; resolved?: string | null }>()

function acquire(key: string, id: ID, variant: 'thumb' | 'full') {
  let e = cache.get(key)
  if (!e) {
    const entry: { url: Promise<string | null>; refs: number; resolved?: string | null } = {
      refs: 0,
      url: db.media.get(id).then((m) => {
        const b = m ? (variant === 'thumb' ? m.thumb ?? m.blob : m.blob) : null
        entry.resolved = b ? URL.createObjectURL(b) : null
        return entry.resolved
      }),
    }
    e = entry
    cache.set(key, e)
  }
  e.refs++
  return e
}

function release(key: string) {
  const e = cache.get(key)
  if (!e) return
  e.refs--
  if (e.refs <= 0) {
    // Small delay so quick remounts (list re-sorts) reuse the URL.
    setTimeout(() => {
      const cur = cache.get(key)
      if (cur && cur.refs <= 0) {
        cache.delete(key)
        cur.url.then((u) => u && URL.revokeObjectURL(u))
      }
    }, 4000)
  }
}

export function useMediaUrl(id: ID | null | undefined, variant: 'thumb' | 'full' = 'thumb'): string | null | undefined {
  const key = id ? `${variant}:${id}` : ''
  const [url, setUrl] = useState<string | null | undefined>(() => (key ? cache.get(key)?.resolved : null))
  useEffect(() => {
    if (!id) { setUrl(null); return }
    let alive = true
    const e = acquire(key, id, variant)
    if (e.resolved !== undefined) setUrl(e.resolved)
    else { setUrl(undefined); e.url.then((u) => alive && setUrl(u)) }
    return () => { alive = false; release(key) }
  }, [id, key, variant])
  return url
}
