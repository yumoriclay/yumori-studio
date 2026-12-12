import { useEffect, useState } from 'react'
import type { BrandStyle } from '../db/types'
import { renderThumb } from './render'
import { pagesFromTemplate } from './store'
import type { TemplateDef } from './templates'

/**
 * Template previews are rendered on demand with the active brand style and
 * kept in memory for the session. One render at a time keeps scrolling smooth.
 */
const cache = new Map<string, Promise<string | null>>()
let queue: Promise<unknown> = Promise.resolve()

function key(t: TemplateDef, formatId: string, style?: BrandStyle) {
  return `${t.id}|${formatId}|${style?.id ?? '-'}:${style?.updatedAt ?? 0}`
}

export function templateThumb(t: TemplateDef, formatId: string, style?: BrandStyle, maxSide = 420, page = 0): Promise<string | null> {
  const k = `${key(t, formatId, style)}|${maxSide}|${page}`
  let p = cache.get(k)
  if (!p) {
    p = (queue = queue.then(async () => {
      try {
        const { pages, width, height } = await pagesFromTemplate(t, formatId, style)
        const blob = await renderThumb(pages[Math.min(page, pages.length - 1)], width, height, maxSide)
        return URL.createObjectURL(blob)
      } catch {
        return null
      }
    })) as Promise<string | null>
    cache.set(k, p)
  }
  return p
}

export function useTemplateThumb(t: TemplateDef | null | undefined, formatId: string, style?: BrandStyle, maxSide = 420, page = 0) {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    if (!t) return
    let alive = true
    setUrl(undefined)
    templateThumb(t, formatId, style, maxSide, page).then((u) => alive && setUrl(u))
    return () => { alive = false }
  }, [t, formatId, style, maxSide, page])
  return url
}

/** Object URL for a stored Blob (e.g. a design or custom-template thumbnail). */
export function useBlobUrl(blob: Blob | undefined | null) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob) { setUrl(null); return }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}
