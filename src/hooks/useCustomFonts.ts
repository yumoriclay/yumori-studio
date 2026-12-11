import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { db } from '../db/db'

/** Registers uploaded brand fonts with the browser so they render everywhere. */
const loaded = new Set<string>()

export function useCustomFonts() {
  const fonts = useLiveQuery(() => db.fonts.toArray(), [])
  useEffect(() => {
    fonts?.forEach(async (f) => {
      if (loaded.has(f.id)) return
      loaded.add(f.id)
      const m = await db.media.get(f.mediaId)
      if (!m) return
      try {
        const face = new FontFace(f.family, await m.blob.arrayBuffer())
        await face.load()
        document.fonts.add(face)
      } catch {
        loaded.delete(f.id)
      }
    })
  }, [fonts])
}

export const BUILTIN_FONTS = [
  { family: 'Fredoka Variable', label: 'Fredoka', role: 'Rounded display (logo-like)' },
  { family: 'Nunito Variable', label: 'Nunito', role: 'Friendly body text' },
  { family: 'Caveat Variable', label: 'Caveat', role: 'Handwritten accent' },
]
