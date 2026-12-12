import { uid } from '../db/db'
import type { ClipAnim, OverlayAnim, VClip, VOverlay } from './types'

/** Pure timeline maths shared by the preview player and the MP4 export. */

export const MIN_CLIP = 0.2

export const clipLength = (c: Pick<VClip, 'in' | 'out' | 'speed'>) => Math.max(0, (c.out - c.in) / c.speed)

export interface Segment {
  clip: VClip
  index: number
  /** Timeline start and length, seconds. */
  start: number
  length: number
}

export function segments(clips: VClip[]): Segment[] {
  let t = 0
  return clips.map((clip, index) => {
    const s = { clip, index, start: t, length: clipLength(clip) }
    t += s.length
    return s
  })
}

export const totalDuration = (clips: VClip[]) => clips.reduce((n, c) => n + clipLength(c), 0)

/** Which clip plays at timeline time t, and at what time inside the source file. */
export function locate(segs: Segment[], t: number): { seg: Segment; local: number; source: number } | null {
  if (!segs.length) return null
  const last = segs[segs.length - 1]
  const seg = segs.find((s) => t < s.start + s.length) ?? last
  const local = Math.max(0, Math.min(seg.length, t - seg.start))
  const source = Math.min(seg.clip.out - 1e-3, seg.clip.in + local * seg.clip.speed)
  return { seg, local, source }
}

/** Splits a clip at timeline time t (inside it). Returns null when too close to an edge. */
export function splitClip(clips: VClip[], t: number): VClip[] | null {
  const segs = segments(clips)
  const at = locate(segs, t)
  if (!at) return null
  const { seg, source } = at
  if (source - seg.clip.in < MIN_CLIP || seg.clip.out - source < MIN_CLIP) return null
  const a: VClip = { ...seg.clip, out: source, exit: 'none' }
  const b: VClip = { ...seg.clip, id: uid(), in: source, enter: 'none' }
  return [...clips.slice(0, seg.index), a, b, ...clips.slice(seg.index + 1)]
}

/** Keeps a trim inside the file and at least MIN_CLIP long. */
export function clampTrim(c: VClip, inPt: number, outPt: number): Pick<VClip, 'in' | 'out'> {
  let i = Math.max(0, Math.min(inPt, c.duration - MIN_CLIP))
  let o = Math.max(i + MIN_CLIP, Math.min(outPt, c.duration))
  if (o > c.duration) { o = c.duration; i = Math.min(i, o - MIN_CLIP) }
  return { in: round(i), out: round(o) }
}

const round = (n: number) => Math.round(n * 1000) / 1000

export interface ClipFx {
  /** 0–1 opacity of the clip. */
  alpha: number
  scale: number
  /** Horizontal shift as a fraction of the width. */
  dx: number
  /** 0–1 white overlay. */
  white: number
  /** Blur radius as a fraction of the shorter side. */
  blur: number
}

const ease = (p: number) => 1 - (1 - p) ** 3

function fxFor(anim: ClipAnim, p: number, entering: boolean): Partial<ClipFx> {
  // p: 0 = fully hidden, 1 = fully shown.
  const e = ease(p)
  switch (anim) {
    case 'fade': return { alpha: e }
    case 'fade-white': return { white: 1 - e }
    case 'zoom': return { alpha: e, scale: entering ? 1.18 - 0.18 * e : 1 + 0.12 * (1 - e) }
    case 'slide': return { dx: (entering ? 1 : -1) * (1 - e) }
    case 'blur': return { alpha: 0.35 + 0.65 * e, blur: 0.03 * (1 - e) }
    default: return {}
  }
}

/** Visual effect of a clip's enter/exit animation at local time (seconds into the clip). */
export function clipFx(c: VClip, local: number, length: number): ClipFx {
  const fx: ClipFx = { alpha: 1, scale: 1, dx: 0, white: 0, blur: 0 }
  const d = Math.min(c.animDuration, length / 2)
  if (d <= 0) return fx
  const apply = (o: Partial<ClipFx>) => {
    if (o.alpha !== undefined) fx.alpha *= o.alpha
    if (o.scale !== undefined) fx.scale *= o.scale
    if (o.dx !== undefined) fx.dx += o.dx
    if (o.white !== undefined) fx.white = Math.max(fx.white, o.white)
    if (o.blur !== undefined) fx.blur = Math.max(fx.blur, o.blur)
  }
  if (c.enter !== 'none' && local < d) apply(fxFor(c.enter, local / d, true))
  if (c.exit !== 'none' && local > length - d) apply(fxFor(c.exit, (length - local) / d, false))
  return fx
}

/** Clip audio fades along with fade-type animations. */
export function clipGain(c: VClip, local: number, length: number): number {
  const d = Math.min(c.animDuration, length / 2)
  let g = c.volume
  if (d > 0 && c.enter !== 'none' && c.enter !== 'slide' && local < d) g *= local / d
  if (d > 0 && c.exit !== 'none' && c.exit !== 'slide' && local > length - d) g *= (length - local) / d
  return Math.max(0, g)
}

export interface OverlayFx { visible: boolean; alpha: number; scale: number; dy: number; rotate: number }

export const OVERLAY_ANIM_TIME = 0.4

export function overlayFx(o: Pick<VOverlay, 'start' | 'end' | 'anim'>, t: number, total: number): OverlayFx {
  const end = o.end ?? total
  if (t < o.start || t > end) return { visible: false, alpha: 0, scale: 1, dy: 0, rotate: 0 }
  const fx: OverlayFx = { visible: true, alpha: 1, scale: 1, dy: 0, rotate: 0 }
  const d = Math.min(OVERLAY_ANIM_TIME, (end - o.start) / 2)
  // Fade in from the start, fade out at the end (but not when it lasts to the very end).
  const pin = d > 0 && o.start > 0.01 ? Math.min(1, (t - o.start) / d) : 1
  const pout = d > 0 && end < total - 0.01 ? Math.min(1, (end - t) / d) : 1
  const p = ease(Math.min(pin, pout))
  const anim: OverlayAnim = o.anim
  if (anim === 'fade') fx.alpha = p
  else if (anim === 'pop') { fx.alpha = Math.min(1, p * 2); fx.scale = p < 1 ? 0.4 + 0.6 * p + Math.sin(p * Math.PI) * 0.18 : 1 }
  else if (anim === 'rise') { fx.alpha = p; fx.dy = (1 - p) * 0.06 }
  else if (anim === 'wiggle') { fx.alpha = p; fx.rotate = Math.sin((t - o.start) * 6) * 6 }
  return fx
}

/** "1:05.3" style time label. */
export function formatTime(s: number, decimals = 1) {
  const m = Math.floor(s / 60)
  const sec = s - m * 60
  return `${m}:${sec.toFixed(decimals).padStart(decimals ? 3 + decimals : 2, '0')}`
}
