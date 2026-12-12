import { ChevronDown, ChevronUp, Eye, EyeOff, Image as ImageIcon, Lock, Shapes, Sparkles, Type, Unlock } from 'lucide-react'
import { useState } from 'react'
import type { ID } from '../../db/types'
import type { DesignElement } from '../types'
import { moveLayers } from './actions'
import type { Editor } from './useDesignEditor'

const ICON = { text: Type, image: ImageIcon, shape: Shapes, decor: Sparkles }

export function layerName(e: DesignElement) {
  if (e.name) return e.name
  if (e.type === 'text') return e.text.split('\n')[0].slice(0, 40) || 'Text'
  if (e.type === 'image') return e.slot?.label ?? 'Image'
  if (e.type === 'shape') return `${e.shape[0].toUpperCase()}${e.shape.slice(1)} shape`
  return e.decor.replace('-', ' ')
}

/** Top-most layer first, like most design tools. */
export function LayersPanel({ ed }: { ed: Editor }) {
  const page = ed.page
  const [renaming, setRenaming] = useState<ID | null>(null)
  if (!page) return null
  const list = [...page.elements].reverse()
  const set = (id: ID, patch: Partial<DesignElement>) => ed.updateElements([id], (e) => ({ ...e, ...patch }) as DesignElement)

  if (!list.length) return <p className="px-4 py-6 text-center text-[0.85rem] text-ink-soft">No layers yet — add text, photos or stickers from the Insert tab.</p>

  return (
    <ul className="space-y-1 p-3" aria-label="Layers">
      {list.map((e, i) => {
        const Icon = ICON[e.type]
        const active = ed.selection.includes(e.id)
        const prevGroup = i > 0 ? list[i - 1].groupId : undefined
        const startsGroup = e.groupId && e.groupId !== prevGroup
        return (
          <li key={e.id}>
            {startsGroup && <div className="mb-0.5 mt-1.5 px-2 text-[0.68rem] font-semibold uppercase tracking-wider text-[#6f5fa6]">Group</div>}
            <div className={`group flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-[0.84rem] transition ${active ? 'bg-petal ring-1 ring-cocoa/30' : 'hover:bg-cream'} ${e.groupId ? 'ml-3' : ''} ${e.hidden ? 'opacity-50' : ''}`}>
              <Icon className="size-4 shrink-0 text-cocoa" aria-hidden />
              {renaming === e.id ? (
                <input autoFocus defaultValue={layerName(e)} aria-label="Layer name" className="min-w-0 flex-1 rounded-md border border-cocoa/25 bg-white px-1.5 py-0.5"
                  onBlur={(ev) => { set(e.id, { name: ev.target.value.trim() || undefined }); setRenaming(null) }}
                  onKeyDown={(ev) => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur(); if (ev.key === 'Escape') setRenaming(null) }} />
              ) : (
                <button type="button" className="min-w-0 flex-1 truncate text-left" title="Click to select · double-click to rename"
                  onClick={(ev) => ed.setSelection(ev.shiftKey || ev.metaKey || ev.ctrlKey ? [...new Set([...ed.selection, e.id])] : [e.id])}
                  onDoubleClick={() => setRenaming(e.id)}>
                  {layerName(e)}{e.brand && <span className="ml-1 rounded-full bg-butter-light px-1.5 text-[0.65rem] text-[#7a6224]">brand</span>}
                </button>
              )}
              <div className="flex items-center opacity-70 group-hover:opacity-100">
                <button type="button" className="rounded p-1 hover:bg-white" aria-label="Move layer up" title="Move up" disabled={i === 0}
                  onClick={() => ed.updatePage((p) => moveLayers(p, [e.id], 'forward'))}><ChevronUp className="size-3.5" /></button>
                <button type="button" className="rounded p-1 hover:bg-white" aria-label="Move layer down" title="Move down" disabled={i === list.length - 1}
                  onClick={() => ed.updatePage((p) => moveLayers(p, [e.id], 'backward'))}><ChevronDown className="size-3.5" /></button>
                <button type="button" className="rounded p-1 hover:bg-white" aria-label={e.hidden ? 'Show layer' : 'Hide layer'} title={e.hidden ? 'Show' : 'Hide'}
                  onClick={() => set(e.id, { hidden: !e.hidden })}>{e.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}</button>
                <button type="button" className={`rounded p-1 hover:bg-white ${e.locked ? 'text-cocoa-deep' : ''}`} aria-label={e.locked ? 'Unlock layer' : 'Lock layer'} title={e.locked ? 'Unlock' : 'Lock'}
                  onClick={() => set(e.id, { locked: !e.locked })}>{e.locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}</button>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
