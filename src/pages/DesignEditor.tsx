import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft, Check, MessageSquareText, CloudOff, Copy, Download, Eye, Grid3x3, History, Layers, Loader2, Maximize, Minus, Palette, Plus, Redo2, Save, Scaling,
  SlidersHorizontal, Sparkles, SquareDashed, Star, Undo2, Wand2, X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Menu } from '../components/Menu'
import { useToast } from '../components/feedback'
import { Button, EmptyState, Field, IconButton, Modal } from '../components/ui'
import type { ID } from '../db/types'
import { relativeTime } from '../lib/format'
import { applyBrand } from '../design/brand'
import { elementAt } from '../design/elements'
import { formatLabel, getFormat } from '../design/formats'
import { activeBrandStyle, createDesign, duplicateDesign, saveAsTemplate } from '../design/store'
import { COLLECTIONS, TEMPLATE_CATEGORIES } from '../design/templates'
import type { DesignStatus, DesignVersion } from '../design/types'
import { copySelection, deleteSelection, duplicateSelection, groupSelection, hasClipboard, moveLayers, nudge, paste, ungroupSelection } from '../design/editor/actions'
import { Canvas } from '../design/editor/Canvas'
import { ExportDialog } from '../design/editor/ExportDialog'
import { INSERT_TABS, InsertPanel, insertPhoto, type InsertTab } from '../design/editor/InsertPanel'
import { LayersPanel } from '../design/editor/LayersPanel'
import { CaptionPanel } from '../content/ui/CaptionPanel'
import { importFiles, PhotoPickerModal, type PickedPhoto } from '../design/editor/PhotoSources'
import { PropertiesPanel } from '../design/editor/PropertiesPanel'
import { QuickPanel } from '../design/editor/QuickPanel'
import { PreviewDialog } from '../design/editor/PreviewDialog'
import { SlidesBar } from '../design/editor/SlidesBar'
import { ResizeDialog, resizeDesignPages, type ResizeTarget } from '../design/editor/ResizeDialog'
import { useDesignEditor, type Editor } from '../design/editor/useDesignEditor'
import { VersionHistory } from '../design/editor/VersionHistory'

type Mode = 'quick' | 'full'
type SidePanel = 'properties' | 'layers' | 'caption'
type MobileSheet = null | InsertTab | 'quick' | 'properties' | 'layers' | 'caption'

const STATUS_LABEL: Record<DesignStatus, string> = { draft: 'Draft', ready: 'Ready to publish', published: 'Published', archived: 'Archived' }

function SaveIndicator({ ed }: { ed: Editor }) {
  const s = ed.saveState
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t) }, [])
  return (
    <span role="status" aria-live="polite" className={`hidden items-center gap-1 text-[0.75rem] sm:inline-flex ${s === 'error' ? 'text-danger' : 'text-ink-soft'}`}>
      {s === 'saving' && <><Loader2 className="size-3.5 animate-spin" />Saving…</>}
      {s === 'unsaved' && <><span className="size-1.5 rounded-full bg-gold" />Unsaved changes</>}
      {s === 'saved' && <><Check className="size-3.5 text-[#5f8f52]" />Saved{ed.lastSavedAt ? ` · ${relativeTime(ed.lastSavedAt)}` : ''}</>}
      {s === 'error' && <><CloudOff className="size-3.5" />Couldn't save — retrying</>}
    </span>
  )
}

export default function DesignEditor() {
  const { id } = useParams<{ id: ID }>()
  const [params] = useSearchParams()
  const ed = useDesignEditor(id!)
  const nav = useNavigate()
  const toast = useToast()
  const style = useLiveQuery(async () => (await activeBrandStyle()) ?? null, [])

  const [mode, setMode] = useState<Mode>(params.get('mode') === 'quick' ? 'quick' : 'full')
  const [insertTab, setInsertTab] = useState<InsertTab>('templates')
  const [side, setSide] = useState<SidePanel>('properties')
  const [sheet, setSheet] = useState<MobileSheet>(null)
  const [zoom, setZoom] = useState<number | 'fit'>('fit')
  const [scale, setScale] = useState(1)
  const [cropId, setCropId] = useState<ID | null>(null)
  const [showSafe, setShowSafe] = useState(true)
  const [showGrid, setShowGrid] = useState(false)
  const [dialog, setDialog] = useState<null | 'export' | 'resize' | 'history' | 'template' | 'preview'>(null)
  const [pickFor, setPickFor] = useState<ID | null>(null)
  const d = ed.design

  // Retry saving after an error.
  useEffect(() => {
    if (ed.saveState !== 'error') return
    const t = setTimeout(() => ed.save(), 4000)
    return () => clearTimeout(t)
  }, [ed.saveState, ed])

  useEffect(() => { if (ed.selected.length && side !== 'properties') setSide('properties') }, [ed.selection]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ───── Photos ───── */
  const fillSlot = useCallback((elId: ID, p: PickedPhoto) => {
    ed.updateElements([elId], (e) => (e.type === 'image' ? { ...e, mediaId: p.mediaId, source: p.source, fit: e.slot ? 'cover' : e.fit, crop: { zoom: 1, ox: 0, oy: 0 } } : e))
    ed.setSelection([elId])
  }, [ed])

  const onDropFiles = useCallback(async (files: File[], at: { x: number; y: number }) => {
    if (!ed.page) return
    const { picked, errors } = await importFiles(files)
    if (errors.length) toast(errors.join(' '), 'error')
    if (!picked.length) return
    const target = elementAt(ed.page, at.x, at.y)
    let rest = picked
    if (target?.type === 'image' && !target.locked) { fillSlot(target.id, picked[0]); rest = picked.slice(1) }
    rest.forEach((p) => insertPhoto(ed, p))
  }, [ed, fillSlot, toast])

  /* ───── Keyboard shortcuts ───── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('[role="dialog"]')) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) ed.redo(); else ed.undo() }
      else if (mod && k === 'y') { e.preventDefault(); ed.redo() }
      else if (mod && k === 's') { e.preventDefault(); ed.save('Saved by you').then(() => toast('Saved — a version was added to history')) }
      else if (mod && k === 'd') { e.preventDefault(); duplicateSelection(ed) }
      else if (mod && k === 'c') { copySelection(ed) }
      else if (mod && k === 'v') { if (hasClipboard()) { e.preventDefault(); paste(ed) } }
      else if (mod && k === 'g') { e.preventDefault(); if (e.shiftKey) ungroupSelection(ed); else groupSelection(ed) }
      else if (mod && k === 'a') { e.preventDefault(); ed.setSelection(ed.page?.elements.filter((x) => !x.hidden).map((x) => x.id) ?? []) }
      else if (mod && e.key === ']') { e.preventDefault(); ed.updatePage((p) => moveLayers(p, ed.selection, e.shiftKey ? 'front' : 'forward')) }
      else if (mod && e.key === '[') { e.preventDefault(); ed.updatePage((p) => moveLayers(p, ed.selection, e.shiftKey ? 'back' : 'backward')) }
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!ed.selected.length) return
        e.preventDefault()
        const skipped = deleteSelection(ed)
        if (skipped) toast('Locked elements were not deleted — unlock them first', 'info')
      } else if (e.key === 'PageDown' || e.key === 'PageUp') {
        e.preventDefault()
        const n = ed.design?.pages.length ?? 1
        ed.setPageIndex(Math.max(0, Math.min(n - 1, ed.pageIndex + (e.key === 'PageDown' ? 1 : -1))))
        ed.setSelection([])
      } else if (e.key === 'Escape') { if (cropId) setCropId(null); else ed.setSelection([]) }
      else if (e.key === 'Enter' && ed.selected.length === 1 && ed.selected[0].type === 'text') {
        e.preventDefault(); window.dispatchEvent(new CustomEvent('yumori:edit-text', { detail: ed.selected[0].id }))
      } else if (e.key.startsWith('Arrow') && ed.selected.length) {
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        nudge(ed, e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0)
      } else if (!mod && (e.key === '+' || e.key === '=')) setZoom((z) => Math.min(4, (z === 'fit' ? scale : z) * 1.2))
      else if (!mod && e.key === '-') setZoom((z) => Math.max(0.1, (z === 'fit' ? scale : z) / 1.2))
      else if (!mod && e.key === '0') setZoom('fit')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ed, cropId, scale, toast])

  /* ───── Actions ───── */
  async function applyBrandStyle() {
    if (!d) return
    const s = await activeBrandStyle()
    ed.updateDoc((doc) => ({ ...doc, pages: applyBrand(doc.pages, s) }))
    ed.setMeta({ brandStyleId: s?.id ?? null })
    toast(`Brand style “${s?.name ?? 'default'}” applied — undo with Ctrl+Z`)
  }
  async function resizeHere(t: ResizeTarget) {
    if (!d) return
    await ed.save(`Before resize to ${t.width}×${t.height}`)
    ed.updateDoc((doc) => ({ ...doc, formatId: t.formatId, width: t.width, height: t.height, pages: resizeDesignPages(doc, t) }))
    setZoom('fit')
    toast(`Resized to ${formatLabel(t.formatId, t.width, t.height)} — check the layout`)
  }
  async function resizeCopy(t: ResizeTarget) {
    if (!d) return
    const copy = await createDesign({ name: `${d.name} (${getFormat(t.formatId)?.label ?? `${t.width}×${t.height}`})`, formatId: t.formatId, width: t.width, height: t.height, pages: resizeDesignPages(d, t), templateId: d.templateId, product: d.product })
    toast('Resized copy created')
    nav(`/studio/d/${copy.id}`)
  }
  async function restore(v: DesignVersion) {
    await ed.save('Before restoring an older version')
    ed.updateDoc(() => structuredClone(v.snapshot))
    ed.setSelection([])
    setZoom('fit')
    toast('Version restored')
  }
  async function duplicate() {
    if (!d) return
    await ed.save()
    const copy = await duplicateDesign(d)
    toast('Design duplicated — you are now editing the copy')
    nav(`/studio/d/${copy.id}`)
  }

  const selectionKey = ed.selection.join(',')
  const hasSel = ed.selected.length > 0
  const sheetTitle = useMemo(() => {
    if (!sheet) return ''
    if (sheet === 'quick') return 'Quick edit'
    if (sheet === 'properties') return 'Edit'
    if (sheet === 'layers') return 'Layers'
    if (sheet === 'caption') return 'Caption'
    return INSERT_TABS.find((t) => t.id === sheet)!.label
  }, [sheet])

  if (d === undefined) return <div className="grid min-h-dvh place-items-center text-cocoa"><Loader2 className="size-8 animate-spin" /></div>
  if (d === null) {
    return (
      <div className="mx-auto max-w-md p-8">
        <EmptyState title="This design isn't here" action={<Link to="/studio"><Button>Back to Design Studio</Button></Link>}>
          It may have been deleted, or it was made in another browser. Designs are stored on this device.
        </EmptyState>
      </div>
    )
  }

  const fmt = getFormat(d.formatId)
  const quick = <QuickPanel ed={ed} onChangeTemplate={() => { setMode('full'); setInsertTab('templates'); setSheet('templates') }} onPickPhoto={setPickFor} onPreview={() => setDialog('preview')} onExport={() => setDialog('export')} />
  const props = hasSel
    ? <PropertiesPanel key={selectionKey} ed={ed} onReplacePhoto={setPickFor} onToast={(m) => toast(m, 'info')} />
    : <NothingSelected ed={ed} onBrand={applyBrandStyle} onResize={() => setDialog('resize')} onBackground={() => { setInsertTab('background'); setSheet('background') }} />

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-cream">
      {/* ───── Top bar ───── */}
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-cocoa/10 bg-paper px-2 sm:gap-2 sm:px-3">
        <IconButton label="Back to Design Studio" onClick={() => { ed.save(); nav('/studio') }}><ArrowLeft className="size-5" /></IconButton>
        <div className="min-w-0 flex-1">
          <input value={d.name} aria-label="Design name" onChange={(e) => ed.updateDoc((doc) => ({ ...doc, name: e.target.value }))}
            className="w-full max-w-72 truncate rounded-lg bg-transparent px-1.5 py-0.5 font-display text-[0.98rem] text-cocoa-deep hover:bg-cream focus:bg-white focus:outline-none" />
          <div className="flex items-center gap-2 px-1.5 text-[0.7rem] text-ink-soft">
            <span className="truncate">{formatLabel(d.formatId, d.width, d.height)}</span>
            <span className="hidden sm:inline">·</span>
            <SaveIndicator ed={ed} />
          </div>
        </div>
        <div role="radiogroup" aria-label="Editing mode" className="hidden rounded-full bg-cream p-0.5 ring-1 ring-cocoa/10 md:flex">
          {(['quick', 'full'] as Mode[]).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-display text-[0.8rem] ${mode === m ? 'bg-cocoa text-white' : 'text-cocoa-deep'}`}>
              {m === 'quick' ? <Wand2 className="size-3.5" /> : <SlidersHorizontal className="size-3.5" />}{m === 'quick' ? 'Quick' : 'Full editor'}
            </button>
          ))}
        </div>
        <IconButton label="Undo (Ctrl+Z)" disabled={!ed.canUndo} onClick={ed.undo}><Undo2 className="size-5" /></IconButton>
        <IconButton label="Redo (Ctrl+Shift+Z)" disabled={!ed.canRedo} onClick={ed.redo}><Redo2 className="size-5" /></IconButton>
        <IconButton label="Save a version (Ctrl+S)" className="hidden sm:inline-flex" onClick={() => ed.save('Saved by you').then(() => toast('Saved — a version was added to history'))}><Save className="size-5" /></IconButton>
        <IconButton label="Preview" className="hidden sm:inline-flex" onClick={() => setDialog('preview')}><Eye className="size-5" /></IconButton>
        <Button size="sm" icon={<Download className="size-4" />} onClick={() => setDialog('export')}><span className="hidden sm:inline">Export</span></Button>
        <Menu label="Design options" items={[
          { label: 'Resize design…', icon: <Scaling className="size-4" />, onSelect: () => setDialog('resize') },
          { label: 'Duplicate design', icon: <Copy className="size-4" />, onSelect: duplicate },
          { label: 'Save as my template…', icon: <Star className="size-4" />, onSelect: () => setDialog('template') },
          { label: 'Version history', icon: <History className="size-4" />, onSelect: () => setDialog('history') },
          { label: 'Apply current brand style', icon: <Palette className="size-4" />, onSelect: applyBrandStyle },
          { label: `${showSafe ? 'Hide' : 'Show'} safe area`, icon: <SquareDashed className="size-4" />, onSelect: () => setShowSafe((v) => !v), hidden: !fmt?.safe },
          { label: `${showGrid ? 'Hide' : 'Show'} profile-grid crop`, icon: <Grid3x3 className="size-4" />, onSelect: () => setShowGrid((v) => !v), hidden: !fmt?.gridCrop },
          ...(['draft', 'ready', 'published'] as DesignStatus[]).filter((s) => s !== d.status).map((s) => ({ label: `Mark as ${STATUS_LABEL[s].toLowerCase()}`, icon: <Check className="size-4" />, onSelect: () => { ed.setMeta({ status: s }); toast(`Marked as ${STATUS_LABEL[s].toLowerCase()}`) } })),
        ]} />
      </header>

      <div className="flex min-h-0 flex-1">
        {/* ───── Left: insert tabs / quick (desktop) ───── */}
        <aside className="hidden w-[22rem] shrink-0 border-r border-cocoa/10 bg-paper md:flex">
          {mode === 'full' ? (
            <>
              <nav aria-label="Insert" className="flex w-[4.25rem] shrink-0 flex-col gap-1 border-r border-cocoa/10 py-2">
                {INSERT_TABS.map((t) => (
                  <button key={t.id} type="button" aria-pressed={insertTab === t.id} onClick={() => setInsertTab(t.id)}
                    className={`mx-1.5 flex flex-col items-center gap-0.5 rounded-xl py-2 text-[0.64rem] font-display transition ${insertTab === t.id ? 'bg-petal text-cocoa-deep' : 'text-ink-soft hover:bg-cream'}`}>
                    <t.icon className="size-5" />{t.label}
                  </button>
                ))}
              </nav>
              <div className="min-w-0 flex-1 overflow-y-auto"><InsertPanel ed={ed} tab={insertTab} style={style ?? undefined} /></div>
            </>
          ) : <div className="min-w-0 flex-1 overflow-y-auto">{quick}</div>}
        </aside>

        {/* ───── Canvas ───── */}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <div className="relative flex min-h-0 flex-1 flex-col">
          <Canvas ed={ed} zoom={zoom} onScale={setScale} cropId={cropId} setCropId={setCropId} showSafe={showSafe} showGrid={showGrid} onDropFiles={onDropFiles} />
          {cropId && (
            <div className="pointer-events-auto absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink/85 py-1.5 pl-4 pr-1.5 text-[0.8rem] text-white shadow-lift">
              Drag to move the photo · scroll to zoom
              <button type="button" onClick={() => setCropId(null)} className="rounded-full bg-white px-3 py-1 font-display text-cocoa-deep">Done</button>
            </div>
          )}
          <div className="absolute bottom-3 right-3 hidden items-center gap-1 rounded-full bg-paper/95 p-1 shadow-soft ring-1 ring-cocoa/10 md:flex">
            <IconButton label="Zoom out (-)" className="size-8" onClick={() => setZoom(Math.max(0.1, scale / 1.2))}><Minus className="size-4" /></IconButton>
            <button type="button" className="w-12 text-center text-[0.78rem] tabular-nums" title="Fit to screen (0)" onClick={() => setZoom('fit')}>{Math.round(scale * 100)}%</button>
            <IconButton label="Zoom in (+)" className="size-8" onClick={() => setZoom(Math.min(4, scale * 1.2))}><Plus className="size-4" /></IconButton>
            <IconButton label="Fit to screen (0)" className="size-8" onClick={() => setZoom('fit')}><Maximize className="size-4" /></IconButton>
          </div>
          </div>
          <SlidesBar ed={ed} label={d.height / d.width <= 1.4 ? 'Slides' : 'Pages'} />
        </main>

        {/* ───── Right: properties / layers (desktop) ───── */}
        <aside className="hidden w-72 shrink-0 flex-col border-l border-cocoa/10 bg-paper lg:flex">
          <div role="tablist" className="flex border-b border-cocoa/10 p-1.5">
            {(['properties', 'layers', 'caption'] as SidePanel[]).map((s) => (
              <button key={s} role="tab" aria-selected={side === s} type="button" onClick={() => setSide(s)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-1.5 font-display text-[0.82rem] ${side === s ? 'bg-petal text-cocoa-deep' : 'text-ink-soft'}`}>
                {s === 'properties' ? <SlidersHorizontal className="size-4" /> : s === 'layers' ? <Layers className="size-4" /> : <MessageSquareText className="size-4" />}{s === 'properties' ? 'Edit' : s === 'layers' ? 'Layers' : 'Caption'}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{side === 'properties' ? props : side === 'layers' ? <LayersPanel ed={ed} /> : <CaptionPanel design={d} onChange={ed.setMeta} />}</div>
        </aside>
      </div>

      {/* ───── Mobile / tablet toolbar ───── */}
      <nav aria-label="Editor tools" className="safe-bottom flex shrink-0 gap-0.5 overflow-x-auto border-t border-cocoa/10 bg-paper px-1 py-1 lg:hidden">
        <ToolTab label="Quick" icon={<Wand2 className="size-5" />} active={sheet === 'quick'} onClick={() => setSheet(sheet === 'quick' ? null : 'quick')} className="md:hidden" />
        <ToolTab label="Edit" icon={<SlidersHorizontal className="size-5" />} active={sheet === 'properties'} onClick={() => setSheet(sheet === 'properties' ? null : 'properties')} badge={hasSel} />
        {INSERT_TABS.map((t) => <ToolTab key={t.id} label={t.label} icon={<t.icon className="size-5" />} active={sheet === t.id} onClick={() => setSheet(sheet === t.id ? null : t.id)} className="md:hidden" />)}
        <ToolTab label="Layers" icon={<Layers className="size-5" />} active={sheet === 'layers'} onClick={() => setSheet(sheet === 'layers' ? null : 'layers')} />
        <ToolTab label="Caption" icon={<MessageSquareText className="size-5" />} active={sheet === 'caption'} onClick={() => setSheet(sheet === 'caption' ? null : 'caption')} />
      </nav>
      {sheet && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex max-h-[55dvh] flex-col rounded-t-[1.75rem] bg-paper shadow-lift ring-1 ring-cocoa/10 lg:hidden" role="dialog" aria-label={sheetTitle}>
          <div className="flex items-center justify-between border-b border-cocoa/10 px-4 py-2">
            <span className="font-display text-cocoa-deep">{sheetTitle}</span>
            <IconButton label="Close panel" onClick={() => setSheet(null)}><X className="size-5" /></IconButton>
          </div>
          <div className="safe-bottom min-h-0 flex-1 overflow-y-auto">
            {sheet === 'quick' ? quick : sheet === 'properties' ? props : sheet === 'layers' ? <LayersPanel ed={ed} /> : sheet === 'caption' ? <CaptionPanel design={d} onChange={ed.setMeta} /> : <InsertPanel ed={ed} tab={sheet} style={style ?? undefined} />}
          </div>
        </div>
      )}

      {/* ───── Dialogs ───── */}
      <PhotoPickerModal open={!!pickFor} onClose={() => setPickFor(null)} onPick={(p) => pickFor && fillSlot(pickFor, p)} />
      <ExportDialog open={dialog === 'export'} onClose={() => setDialog(null)} design={d} pageIndex={ed.pageIndex} onExported={(r) => ed.setMeta({ exports: [...d.exports, r].slice(-50) })} />
      <ResizeDialog open={dialog === 'resize'} onClose={() => setDialog(null)} design={d} onResize={resizeHere} onCopy={resizeCopy} />
      <VersionHistory open={dialog === 'history'} onClose={() => setDialog(null)} designId={d.id} onRestore={restore} />
      <PreviewDialog open={dialog === 'preview'} onClose={() => setDialog(null)} design={d} pageIndex={ed.pageIndex} />
      <SaveTemplateDialog open={dialog === 'template'} onClose={() => setDialog(null)} ed={ed} />
    </div>
  )
}

function ToolTab({ label, icon, active, onClick, badge, className = '' }: { label: string; icon: React.ReactNode; active: boolean; onClick: () => void; badge?: boolean; className?: string }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={`relative flex min-w-[3.9rem] flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[0.65rem] font-display ${active ? 'bg-petal text-cocoa-deep' : 'text-ink-soft'} ${className}`}>
      {icon}{label}
      {badge && <span className="absolute right-3 top-1 size-2 rounded-full bg-rose" />}
    </button>
  )
}

function NothingSelected({ ed, onBrand, onResize, onBackground }: { ed: Editor; onBrand: () => void; onResize: () => void; onBackground: () => void }) {
  const d = ed.design!
  return (
    <div className="space-y-4 p-4">
      <div className="rounded-2xl bg-cream p-4 text-center ring-1 ring-cocoa/10">
        <Sparkles className="mx-auto size-6 text-rose" />
        <p className="mt-2 text-[0.85rem] text-ink-soft">Click anything on the canvas to edit it. Double-click text to type, or a photo to move it inside its frame.</p>
      </div>
      <div className="space-y-2">
        <Button variant="outline" className="w-full" icon={<Palette className="size-4" />} onClick={onBackground}>Change background</Button>
        <Button variant="outline" className="w-full" icon={<Wand2 className="size-4" />} onClick={onBrand}>Apply current brand style</Button>
        <Button variant="outline" className="w-full" icon={<Scaling className="size-4" />} onClick={onResize}>Resize design</Button>
      </div>
      <dl className="space-y-1 text-[0.78rem] text-ink-soft">
        <div className="flex justify-between"><dt>Canvas</dt><dd>{d.width}×{d.height}px</dd></div>
        <div className="flex justify-between"><dt>Layers</dt><dd>{ed.page?.elements.length ?? 0}</dd></div>
        <div className="flex justify-between"><dt>Exports</dt><dd>{d.exports.length}</dd></div>
      </dl>
      <details className="text-[0.75rem] text-ink-soft">
        <summary className="cursor-pointer font-display text-cocoa-deep">Keyboard shortcuts</summary>
        <ul className="mt-2 space-y-0.5">
          <li>Ctrl+Z / Ctrl+Shift+Z — undo / redo</li><li>Ctrl+S — save a version</li><li>Ctrl+D — duplicate</li>
          <li>Ctrl+C / Ctrl+V — copy / paste</li><li>Ctrl+G / Ctrl+Shift+G — group / ungroup</li><li>Ctrl+] / Ctrl+[ — forward / backward</li>
          <li>Arrows — nudge (Shift = 10px)</li><li>Delete — remove</li><li>Enter — edit text</li><li>+ / − / 0 — zoom / fit</li>
          <li>Shift while rotating — 15° steps · Alt while moving — no snapping</li>
        </ul>
      </details>
    </div>
  )
}

function SaveTemplateDialog({ open, onClose, ed }: { open: boolean; onClose: () => void; ed: Editor }) {
  const d = ed.design!
  const toast = useToast()
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>(TEMPLATE_CATEGORIES[0])
  const [collection, setCollection] = useState<string>(COLLECTIONS[0].id)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setName(d.name) }, [open, d.name])
  return (
    <Modal open={open} onClose={onClose} title="Save as my template" size="sm" footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={!name.trim()} onClick={async () => {
        setBusy(true)
        await saveAsTemplate(d, { name: name.trim(), category, collection, basedOn: d.templateId })
        setBusy(false); onClose(); toast('Saved to My templates')
      }}>Save template</Button>
    </>}>
      <div className="space-y-3">
        <p className="text-[0.85rem] text-ink-soft">A copy of this design is saved as a reusable template. Later changes to this design don't change the template.</p>
        <Field label="Template name"><input className="field" value={name} onChange={(e) => setName(e.target.value)} data-autofocus /></Field>
        <Field label="Category"><select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>{TEMPLATE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Collection"><select className="field" value={collection} onChange={(e) => setCollection(e.target.value)}>{COLLECTIONS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      </div>
    </Modal>
  )
}

