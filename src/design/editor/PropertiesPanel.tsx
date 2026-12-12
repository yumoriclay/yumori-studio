import {
  AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronUp, Copy, FlipHorizontal, Group, Lock, RotateCw, Trash2, Ungroup, Unlock,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { ID } from '../../db/types'
import { textHeight } from '../render'
import type { DesignElement, ImageEl, MaskShape, PhotoFit, ShapeEl, TextEl } from '../types'
import { alignSelection, deleteSelection, duplicateSelection, groupSelection, moveLayers, patchText, setLocked, ungroupSelection, type Align } from './actions'
import { ColorPicker, NumberField, Row, Section, Segmented, Slider, useFontOptions } from './controls'
import type { Editor } from './useDesignEditor'

const MASKS: { value: MaskShape; label: string }[] = [
  { value: 'rect', label: 'Rectangle' }, { value: 'circle', label: 'Circle' }, { value: 'arch', label: 'Arch' }, { value: 'scallop', label: 'Scallop' },
  { value: 'heart', label: 'Heart' }, { value: 'cloud', label: 'Cloud' }, { value: 'blob', label: 'Blob' }, { value: 'ticket', label: 'Ticket' },
]

function Tool({ label, onClick, children, disabled, danger }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled}
      className={`grid h-9 flex-1 place-items-center rounded-xl bg-cream ring-1 ring-cocoa/10 transition hover:bg-petal disabled:opacity-40 ${danger ? 'text-danger' : 'text-cocoa-deep'}`}>
      {children}
    </button>
  )
}

export function PropertiesPanel({ ed, onReplacePhoto, onToast }: { ed: Editor; onReplacePhoto: (id: ID) => void; onToast: (m: string) => void }) {
  const sel = ed.selected
  const single = sel.length === 1 ? sel[0] : null
  const ids = sel.map((e) => e.id)
  const fonts = useFontOptions()

  /** Slider helpers: one undo step per drag. */
  const live = (fn: (v: number) => void) => ({ onChange: (v: number) => { ed.beginGesture(); fn(v) }, onCommit: ed.endGesture })
  const upd = (fn: (e: DesignElement) => DesignElement) => ed.updateElements(ids, fn)

  if (!sel.length) return null
  const anyLocked = sel.some((e) => e.locked)
  const grouped = sel.length > 1 && sel.every((e) => e.groupId && e.groupId === sel[0].groupId)

  return (
    <div>
      <Section title={single ? ({ text: 'Text', image: single.type === 'image' && single.slot ? 'Photo' : 'Image', shape: 'Shape', decor: 'Decoration' } as const)[single.type] : `${sel.length} elements${grouped ? ' (group)' : ''}`}>
        <div className="flex gap-1.5">
          <Tool label="Duplicate (Ctrl+D)" onClick={() => duplicateSelection(ed)}><Copy className="size-4" /></Tool>
          <Tool label={anyLocked ? 'Unlock' : 'Lock'} onClick={() => setLocked(ed, !anyLocked)}>{anyLocked ? <Unlock className="size-4" /> : <Lock className="size-4" />}</Tool>
          {sel.length > 1 && (grouped
            ? <Tool label="Ungroup (Ctrl+Shift+G)" onClick={() => ungroupSelection(ed)}><Ungroup className="size-4" /></Tool>
            : <Tool label="Group (Ctrl+G)" onClick={() => groupSelection(ed)}><Group className="size-4" /></Tool>)}
          {single?.groupId && sel.length === 1 && <Tool label="Remove from group" onClick={() => ungroupSelection(ed)}><Ungroup className="size-4" /></Tool>}
          <Tool label="Delete (Del)" danger onClick={() => { const skipped = deleteSelection(ed); if (skipped) onToast(`${skipped} locked element${skipped > 1 ? 's were' : ' was'} not deleted — unlock first`) }}><Trash2 className="size-4" /></Tool>
        </div>
        {anyLocked && <p className="rounded-xl bg-butter-light px-3 py-2 text-[0.78rem] text-[#7a6224]">Locked: can't be moved or deleted by accident. Unlock to change position.</p>}
      </Section>

      {single?.type === 'text' && <TextProps ed={ed} e={single} fonts={fonts} live={live} />}
      {single?.type === 'image' && <ImageProps ed={ed} e={single} live={live} onReplace={() => onReplacePhoto(single.id)} />}
      {single?.type === 'shape' && <ShapeProps ed={ed} e={single} live={live} />}
      {single?.type === 'decor' && (
        <Section title="Color">
          <ColorPicker value={single.paint} onChange={(paint) => upd((e) => ({ ...e, paint }) as DesignElement)} />
        </Section>
      )}

      <Section title="Arrange">
        {single && !single.locked && (
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField label="X" value={single.x} onChange={(x) => upd((e) => ({ ...e, x }))} />
            <NumberField label="Y" value={single.y} onChange={(y) => upd((e) => ({ ...e, y }))} />
            <NumberField label="W" value={single.w} onChange={(w) => upd((e) => {
              const n = { ...e, w: Math.max(10, w) }
              return n.type === 'text' ? { ...n, h: textHeight(n) } : n
            })} />
            <NumberField label="H" value={single.h} onChange={(h) => single.type !== 'text' && upd((e) => ({ ...e, h: Math.max(10, h) }))} />
          </div>
        )}
        {single && !single.locked && (
          <Row label="Rotation" hint="Shift-drag snaps to 15°">
            <Slider label="Rotation" min={-180} max={180} value={single.rotation} suffix="°" {...live((rotation) => upd((e) => ({ ...e, rotation })))} />
          </Row>
        )}
        <Row label="Opacity">
          <Slider label="Opacity" min={0} max={100} value={Math.round((single?.opacity ?? 1) * 100)} suffix="%" {...live((v) => upd((e) => ({ ...e, opacity: v / 100 })))} />
        </Row>
        <Row label="Layer order">
          <div className="flex gap-1.5">
            <Tool label="Bring to front" onClick={() => ed.updatePage((p) => moveLayers(p, ids, 'front'))}><ArrowUpToLine className="size-4" /></Tool>
            <Tool label="Bring forward" onClick={() => ed.updatePage((p) => moveLayers(p, ids, 'forward'))}><ChevronUp className="size-4" /></Tool>
            <Tool label="Send backward" onClick={() => ed.updatePage((p) => moveLayers(p, ids, 'backward'))}><ChevronDown className="size-4" /></Tool>
            <Tool label="Send to back" onClick={() => ed.updatePage((p) => moveLayers(p, ids, 'back'))}><ArrowDownToLine className="size-4" /></Tool>
          </div>
        </Row>
        {!anyLocked && (
          <Row label="Align to page">
            <div className="grid grid-cols-6 gap-1">
              {([['left', '⇤'], ['hcenter', '↔'], ['right', '⇥'], ['top', '⤒'], ['vcenter', '↕'], ['bottom', '⤓']] as [Align, string][]).map(([a, icon]) => (
                <Tool key={a} label={`Align ${a.replace('h', 'horizontal ').replace('v', 'vertical ')}`} onClick={() => alignSelection(ed, a)}><span className="text-[0.95rem]">{icon}</span></Tool>
              ))}
            </div>
          </Row>
        )}
        {single && (
          <Row label="Shadow">
            <Segmented label="Shadow" value={single.shadow ? 'on' : 'off'} onChange={(v) => upd((e) => ({ ...e, shadow: v === 'on' ? { color: 'rgba(138,86,84,0.25)', blur: 30, x: 0, y: 14 } : undefined }))}
              options={[{ value: 'off', label: 'None' }, { value: 'on', label: 'Soft' }]} />
          </Row>
        )}
      </Section>
    </div>
  )
}

type Live = (fn: (v: number) => void) => { onChange: (v: number) => void; onCommit: () => void }

function TextProps({ ed, e, fonts, live }: { ed: Editor; e: TextEl; fonts: { family: string; label: string }[]; live: Live }) {
  const set = (p: Partial<TextEl>, override = false) => patchText(ed, e.id, p, override)
  const liveText = (fn: (v: number) => Partial<TextEl>) => live((v) => set(fn(v)))
  return (
    <>
      <Section title="Content">
        {e.binding && (
          <p className="rounded-xl bg-lavender-light px-3 py-2 text-[0.75rem] text-[#5d4f86]">
            {e.overridden ? 'Edited by you — product updates won’t change it.' : `Filled from the product (${e.label ?? e.binding.replace('product.', '')}).`}
          </p>
        )}
        <textarea aria-label="Text content" value={e.text} rows={3} onChange={(ev) => set({ text: ev.target.value }, true)}
          className="field min-h-20 text-[0.9rem]" />
        <button type="button" className="text-[0.75rem] text-cocoa hover:underline" onClick={() => window.dispatchEvent(new CustomEvent('yumori:edit-text', { detail: e.id }))}>Edit on canvas (double-click)</button>
      </Section>
      <Section title="Font">
        <select aria-label="Font" className="field py-2 text-[0.88rem]" value={e.font.family}
          onChange={(ev) => set({ font: { family: ev.target.value } })} style={{ fontFamily: `"${e.font.family}"` }}>
          {fonts.map((f) => <option key={f.family} value={f.family} style={{ fontFamily: `"${f.family}"` }}>{f.label}{e.font.role && f.family === e.font.family ? ` (brand ${e.font.role})` : ''}</option>)}
        </select>
        <Row label="Size"><Slider label="Font size" min={8} max={400} value={Math.round(e.size)} {...liveText((size) => ({ size, fitH: undefined, fitSize: undefined }))} /></Row>
        <Row label="Weight">
          <Segmented label="Weight" value={String(e.weight >= 700 ? 700 : e.weight >= 600 ? 600 : e.weight >= 500 ? 500 : 400)} onChange={(v) => set({ weight: Number(v) })}
            options={[{ value: '400', label: 'Regular' }, { value: '500', label: 'Medium' }, { value: '600', label: 'Semi' }, { value: '700', label: 'Bold' }]} />
        </Row>
        <div className="flex gap-1.5">
          <Segmented label="Alignment" value={e.align} onChange={(align) => set({ align })} options={[
            { value: 'left', label: <AlignLeft className="size-4" />, title: 'Align left' }, { value: 'center', label: <AlignCenter className="size-4" />, title: 'Center' }, { value: 'right', label: <AlignRight className="size-4" />, title: 'Align right' },
          ]} />
          <button type="button" aria-pressed={!!e.italic} title="Italic" onClick={() => set({ italic: !e.italic })} className={`h-9 w-9 rounded-xl font-serif italic ring-1 ring-cocoa/10 ${e.italic ? 'bg-cocoa text-white' : 'bg-cream'}`}>I</button>
          <button type="button" aria-pressed={!!e.uppercase} title="Uppercase" onClick={() => set({ uppercase: !e.uppercase })} className={`h-9 w-10 rounded-xl text-[0.75rem] font-bold ring-1 ring-cocoa/10 ${e.uppercase ? 'bg-cocoa text-white' : 'bg-cream'}`}>AA</button>
        </div>
        <Row label="Line spacing"><Slider label="Line spacing" min={0.6} max={3} step={0.05} value={e.lineHeight} {...liveText((lineHeight) => ({ lineHeight }))} /></Row>
        <Row label="Letter spacing"><Slider label="Letter spacing" min={-10} max={60} step={0.5} value={e.letterSpacing} suffix="px" {...liveText((letterSpacing) => ({ letterSpacing }))} /></Row>
      </Section>
      <Section title="Text color">
        <ColorPicker value={e.paint} onChange={(paint) => set({ paint })} />
      </Section>
      <Section title="Label background">
        <ColorPicker label="Label color" value={e.bg?.paint ?? null} allowNone onNone={() => set({ bg: undefined })}
          onChange={(paint) => set({ bg: { padX: e.size * 0.5, padY: e.size * 0.25, radius: e.size, ...e.bg, paint } })} />
        {e.bg && <Row label="Roundness"><Slider label="Label roundness" min={0} max={200} value={Math.round(e.bg.radius)} {...liveText((radius) => ({ bg: { ...e.bg!, radius } }))} /></Row>}
      </Section>
      <Section title="Outline">
        <ColorPicker label="Outline color" value={e.stroke?.paint ?? null} allowNone onNone={() => set({ stroke: undefined })}
          onChange={(paint) => set({ stroke: { width: Math.max(2, e.size * 0.04), ...e.stroke, paint } })} />
        {e.stroke && <Row label="Outline width"><Slider label="Outline width" min={1} max={30} value={Math.round(e.stroke.width)} {...liveText((width) => ({ stroke: { ...e.stroke!, width } }))} /></Row>}
      </Section>
    </>
  )
}

function ImageProps({ ed, e, live, onReplace }: { ed: Editor; e: ImageEl; live: Live; onReplace: () => void }) {
  const set = (p: Partial<ImageEl>) => ed.updateElements([e.id], (x) => ({ ...x, ...p }) as DesignElement)
  const zoom = e.fit === 'manual' ? e.crop.zoom : 1
  return (
    <>
      <Section title="Photo">
        <button type="button" onClick={onReplace} className="w-full rounded-xl bg-cocoa py-2 font-display text-[0.88rem] text-white shadow-stamp hover:bg-cocoa-deep">
          {e.mediaId ? 'Replace photo' : 'Add photo'}
        </button>
        {e.mediaId && (<>
          <Row label="Placement">
            <Segmented<PhotoFit> label="Photo placement" value={e.fit} onChange={(fit) => set({ fit, crop: fit === 'manual' ? e.crop : { zoom: 1, ox: 0, oy: 0 } })} options={[
              { value: 'contain', label: 'Auto Fit', title: 'Show the whole photo' },
              { value: 'cover', label: 'Auto Crop', title: 'Fill the frame, centered' },
              { value: 'manual', label: 'Manual', title: 'Zoom and drag yourself' },
            ]} />
          </Row>
          <Row label="Zoom" hint="Double-click the photo to drag it">
            <Slider label="Photo zoom" min={1} max={5} step={0.01} value={zoom} {...live((z) => set({ fit: 'manual', crop: { ...e.crop, zoom: z } }))} />
          </Row>
          {e.fit === 'manual' && (<>
            <Row label="Horizontal position"><Slider label="Horizontal position" min={-100} max={100} value={Math.round(e.crop.ox * 100)} {...live((v) => set({ crop: { ...e.crop, ox: v / 100 } }))} /></Row>
            <Row label="Vertical position"><Slider label="Vertical position" min={-100} max={100} value={Math.round(e.crop.oy * 100)} {...live((v) => set({ crop: { ...e.crop, oy: v / 100 } }))} /></Row>
          </>)}
          <div className="flex gap-1.5">
            <Tool label="Rotate photo 90°" onClick={() => set({ turn: (((e.turn + 90) % 360) as ImageEl['turn']) })}><RotateCw className="size-4" /></Tool>
            <Tool label="Flip horizontally" onClick={() => set({ flipX: !e.flipX })}><FlipHorizontal className="size-4" /></Tool>
            {e.slot && <Tool label="Clear photo (keep slot)" onClick={() => set({ mediaId: null, source: undefined })}><Trash2 className="size-4" /></Tool>}
          </div>
          <p className="text-[0.72rem] text-ink-soft">The original photo is never changed — only how it's shown here.</p>
        </>)}
      </Section>
      <Section title="Frame shape">
        <div className="grid grid-cols-4 gap-1.5">
          {MASKS.map((m) => (
            <button key={m.value} type="button" onClick={() => set({ mask: m.value })} aria-pressed={e.mask === m.value}
              className={`rounded-xl px-1 py-2 text-[0.7rem] ring-1 transition ${e.mask === m.value ? 'bg-cocoa text-white ring-cocoa' : 'bg-cream ring-cocoa/10 hover:bg-petal'}`}>{m.label}</button>
          ))}
        </div>
        {(e.mask === 'rect' || e.mask === 'ticket') && <Row label="Corner radius"><Slider label="Corner radius" min={0} max={Math.round(Math.min(e.w, e.h) / 2)} value={Math.round(e.radius)} {...live((radius) => set({ radius }))} /></Row>}
      </Section>
      <Section title="Border">
        <ColorPicker label="Border color" value={e.border?.paint ?? null} allowNone onNone={() => set({ border: undefined })}
          onChange={(paint) => set({ border: { width: 12, ...e.border, paint } })} />
        {e.border && (<>
          <Row label="Border width"><Slider label="Border width" min={1} max={80} value={Math.round(e.border.width)} {...live((width) => set({ border: { ...e.border!, width } }))} /></Row>
          <Segmented label="Border style" value={e.border.dash ? 'dash' : 'solid'} onChange={(v) => set({ border: { ...e.border!, dash: v === 'dash' } })} options={[{ value: 'solid', label: 'Solid' }, { value: 'dash', label: 'Stitched' }]} />
        </>)}
      </Section>
    </>
  )
}

function ShapeProps({ ed, e, live }: { ed: Editor; e: ShapeEl; live: Live }) {
  const set = (p: Partial<ShapeEl>) => ed.updateElements([e.id], (x) => ({ ...x, ...p }) as DesignElement)
  return (
    <>
      {e.shape !== 'line' && (
        <Section title="Fill">
          <ColorPicker label="Fill" value={e.fill} allowNone onNone={() => set({ fill: null })} onChange={(fill) => set({ fill })} />
        </Section>
      )}
      <Section title={e.shape === 'line' ? 'Line' : 'Border'}>
        <ColorPicker label="Border color" value={e.stroke?.paint ?? null} allowNone={e.shape !== 'line'} onNone={() => set({ stroke: undefined })}
          onChange={(paint) => set({ stroke: { width: 6, ...e.stroke, paint } })} />
        {e.stroke && (<>
          <Row label="Width"><Slider label="Border width" min={1} max={60} value={Math.round(e.stroke.width)} {...live((width) => set({ stroke: { ...e.stroke!, width } }))} /></Row>
          <Segmented label="Border style" value={e.stroke.dash ? 'dash' : 'solid'} onChange={(v) => set({ stroke: { ...e.stroke!, dash: v === 'dash' } })} options={[{ value: 'solid', label: 'Solid' }, { value: 'dash', label: 'Dashed' }]} />
        </>)}
        {(e.shape === 'rect' || e.shape === 'ticket') && <Row label="Corner radius"><Slider label="Corner radius" min={0} max={Math.round(Math.min(e.w, e.h) / 2)} value={Math.round(e.radius)} {...live((radius) => set({ radius }))} /></Row>}
      </Section>
    </>
  )
}
