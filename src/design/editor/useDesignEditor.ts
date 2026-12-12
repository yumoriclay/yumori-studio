import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { db } from '../../db/db'
import type { ID } from '../../db/types'
import { expandGroups } from '../elements'
import { saveDesign } from '../store'
import type { Design, DesignElement, Page } from '../types'

/** The undoable part of a design. */
type Doc = Pick<Design, 'name' | 'formatId' | 'width' | 'height' | 'pages'>
export type SaveState = 'saved' | 'saving' | 'unsaved' | 'error'

const HISTORY_LIMIT = 100
const AUTOSAVE_MS = 1200

export function useDesignEditor(designId: ID) {
  const [design, setDesign] = useState<Design | null | undefined>(undefined)
  const [rawPageIndex, setPageIndex] = useState(0)
  const [selection, setSelectionRaw] = useState<ID[]>([])
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null)
  // Clamped, so undoing an added slide never points past the last page.
  const pageIndex = Math.max(0, Math.min(rawPageIndex, (design?.pages.length ?? 1) - 1))
  const past = useRef<Doc[]>([])
  const future = useRef<Doc[]>([])
  const gestureBase = useRef<Doc | null>(null)
  const [historyTick, setHistoryTick] = useState(0)
  const latest = useRef<Design | null>(null)
  const saveTimer = useRef<number | undefined>(undefined)
  const saving = useRef<Promise<unknown> | null>(null)
  const dirty = useRef(false)

  useEffect(() => {
    let alive = true
    db.designs.get(designId).then((d) => {
      if (!alive) return
      setDesign(d ?? null)
      latest.current = d ?? null
      setLastSavedAt(d?.updatedAt ?? null)
    })
    return () => { alive = false }
  }, [designId])

  const snapshot = (d: Design): Doc => ({ name: d.name, formatId: d.formatId, width: d.width, height: d.height, pages: d.pages })

  const persist = useCallback(async (label?: string) => {
    const d = latest.current
    if (!d) return
    window.clearTimeout(saveTimer.current)
    dirty.current = false
    setSaveState('saving')
    try {
      await saving.current // never two writes at once
      const p = saveDesign(d, label)
      saving.current = p
      const saved = await p
      // Keep newer edits made while saving; only adopt server fields.
      latest.current = { ...latest.current!, revision: saved.revision, updatedAt: saved.updatedAt, thumb: saved.thumb }
      setLastSavedAt(saved.updatedAt)
      setSaveState(dirty.current ? 'unsaved' : 'saved')
    } catch {
      dirty.current = true
      setSaveState('error')
    }
  }, [])

  const scheduleSave = useCallback(() => {
    dirty.current = true
    setSaveState('unsaved')
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => persist(), AUTOSAVE_MS)
  }, [persist])

  /** Replace the whole design (meta fields not in history, e.g. status, caption). */
  const setMeta = useCallback((patch: Partial<Design>) => {
    if (!latest.current) return
    latest.current = { ...latest.current, ...patch }
    setDesign(latest.current)
    scheduleSave()
  }, [scheduleSave])

  const apply = useCallback((next: Doc, pushHistory: boolean) => {
    const cur = latest.current
    if (!cur) return
    if (pushHistory) {
      past.current.push(snapshot(cur))
      if (past.current.length > HISTORY_LIMIT) past.current.shift()
      future.current = []
      setHistoryTick((t) => t + 1)
    }
    latest.current = { ...cur, ...next }
    setDesign(latest.current)
    scheduleSave()
  }, [scheduleSave])

  /** Change the document. Inside a gesture (drag), history is recorded once at the end. */
  const updateDoc = useCallback((fn: (d: Doc) => Doc) => {
    const cur = latest.current
    if (!cur) return
    apply(fn(snapshot(cur)), !gestureBase.current)
  }, [apply])

  const updatePage = useCallback((fn: (p: Page) => Page, index = pageIndex) => {
    updateDoc((d) => ({ ...d, pages: d.pages.map((p, i) => (i === index ? fn(p) : p)) }))
  }, [pageIndex, updateDoc])

  const updateElements = useCallback((ids: ID[], fn: (e: DesignElement) => DesignElement) => {
    const set = new Set(ids)
    updatePage((p) => ({ ...p, elements: p.elements.map((e) => (set.has(e.id) ? fn(e) : e)) }))
  }, [updatePage])

  const beginGesture = useCallback(() => {
    if (latest.current && !gestureBase.current) gestureBase.current = snapshot(latest.current)
  }, [])
  const endGesture = useCallback(() => {
    const base = gestureBase.current
    gestureBase.current = null
    if (base && latest.current && JSON.stringify(base.pages) !== JSON.stringify(latest.current.pages)) {
      past.current.push(base)
      if (past.current.length > HISTORY_LIMIT) past.current.shift()
      future.current = []
      setHistoryTick((t) => t + 1)
    }
  }, [])

  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (!prev || !latest.current) return
    future.current.push(snapshot(latest.current))
    latest.current = { ...latest.current, ...prev }
    setDesign(latest.current)
    setHistoryTick((t) => t + 1)
    scheduleSave()
  }, [scheduleSave])

  const redo = useCallback(() => {
    const next = future.current.pop()
    if (!next || !latest.current) return
    past.current.push(snapshot(latest.current))
    latest.current = { ...latest.current, ...next }
    setDesign(latest.current)
    setHistoryTick((t) => t + 1)
    scheduleSave()
  }, [scheduleSave])

  const page = design?.pages[pageIndex]

  const setSelection = useCallback((ids: ID[]) => {
    const p = latest.current?.pages[pageIndex]
    setSelectionRaw(p ? expandGroups(p, ids) : ids)
  }, [pageIndex])

  // Drop selected ids that no longer exist (after undo/delete).
  useEffect(() => {
    if (!page) return
    setSelectionRaw((s) => {
      const f = s.filter((id) => page.elements.some((e) => e.id === id))
      return f.length === s.length ? s : f
    })
  }, [page])

  // Save before leaving; warn if a save is pending.
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (saveState === 'unsaved' || saveState === 'saving') { e.preventDefault(); persist() }
    }
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [saveState, persist])
  useEffect(() => () => {
    // Flush pending changes when the editor closes.
    window.clearTimeout(saveTimer.current)
    if (dirty.current && latest.current) saveDesign(latest.current)
  }, [])

  const selected = useMemo(() => page?.elements.filter((e) => selection.includes(e.id)) ?? [], [page, selection])

  return {
    design, page, pageIndex, setPageIndex, selection, selected, setSelection,
    updateDoc, updatePage, updateElements, setMeta, beginGesture, endGesture,
    undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0, historyTick,
    saveState, lastSavedAt, save: persist,
  }
}

export type Editor = ReturnType<typeof useDesignEditor>
