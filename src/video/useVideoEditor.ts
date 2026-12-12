import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from '../db/db'
import type { ID } from '../db/types'
import type { VideoDoc, VideoProject } from './types'

export type VSelection = { kind: 'clip' | 'overlay' | 'sound'; id: ID } | null
export type SaveState = 'saved' | 'saving' | 'unsaved' | 'error'

const HISTORY = 80
/** Changes closer together than this (e.g. dragging a slider) become one undo step. */
const COALESCE_MS = 600

const docOf = (p: VideoProject): VideoDoc => ({
  name: p.name, clips: p.clips, frame: p.frame, overlays: p.overlays, sounds: p.sounds, music: p.music,
  background: p.background, formatId: p.formatId, width: p.width, height: p.height,
})

export function useVideoEditor(id: ID) {
  const [project, setProject] = useState<VideoProject | null | undefined>(undefined)
  const [selection, setSelection] = useState<VSelection>(null)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const past = useRef<VideoDoc[]>([])
  const future = useRef<VideoDoc[]>([])
  const lastPush = useRef(0)
  const latest = useRef<VideoProject | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [, bump] = useState(0)

  useEffect(() => {
    let alive = true
    db.videoProjects.get(id).then((p) => { if (alive) { latest.current = p ?? null; setProject(p ?? null) } })
    return () => { alive = false }
  }, [id])

  const save = useCallback(async () => {
    clearTimeout(timer.current)
    const p = latest.current
    if (!p) return
    setSaveState('saving')
    try {
      const updatedAt = Date.now()
      await db.videoProjects.update(p.id, { ...docOf(p), updatedAt })
      latest.current = { ...p, updatedAt }
      setSaveState('saved')
    } catch {
      setSaveState('error')
    }
  }, [])

  const scheduleSave = useCallback(() => {
    setSaveState('unsaved')
    clearTimeout(timer.current)
    timer.current = setTimeout(save, 1000)
  }, [save])

  // Save before leaving the page.
  useEffect(() => {
    const flush = () => { if (timer.current) void save() }
    window.addEventListener('pagehide', flush)
    return () => { window.removeEventListener('pagehide', flush); flush() }
  }, [save])

  const apply = useCallback((next: VideoProject) => {
    latest.current = next
    setProject(next)
    scheduleSave()
  }, [scheduleSave])

  /** Change the project. `coalesce` merges rapid changes (slider drags) into one undo step. */
  const update = useCallback((fn: (p: VideoProject) => VideoProject, coalesce = false) => {
    const cur = latest.current
    if (!cur) return
    const now = Date.now()
    if (!(coalesce && now - lastPush.current < COALESCE_MS)) {
      past.current = [...past.current.slice(-(HISTORY - 1)), docOf(cur)]
      future.current = []
    }
    lastPush.current = coalesce ? now : 0
    apply(fn(cur))
  }, [apply])

  const undo = useCallback(() => {
    const cur = latest.current
    const prev = past.current.pop()
    if (!cur || !prev) return
    future.current.push(docOf(cur))
    lastPush.current = 0
    apply({ ...cur, ...prev })
    bump((n) => n + 1)
  }, [apply])

  const redo = useCallback(() => {
    const cur = latest.current
    const next = future.current.pop()
    if (!cur || !next) return
    past.current.push(docOf(cur))
    lastPush.current = 0
    apply({ ...cur, ...next })
    bump((n) => n + 1)
  }, [apply])

  /** Saves fields that are not part of undo history (thumbnail, export log). */
  const setMeta = useCallback(async (patch: Partial<Pick<VideoProject, 'thumb' | 'exports'>>) => {
    const cur = latest.current
    if (!cur) return
    latest.current = { ...cur, ...patch }
    setProject(latest.current)
    await db.videoProjects.update(cur.id, patch)
  }, [])

  return {
    project, update, undo, redo, save, setMeta, saveState, selection, setSelection,
    canUndo: past.current.length > 0, canRedo: future.current.length > 0,
  }
}

export type VideoEditor = ReturnType<typeof useVideoEditor>
