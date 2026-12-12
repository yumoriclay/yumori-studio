import 'fake-indexeddb/auto'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db, uid } from '../db/db'
import { isMediaReferenced, releaseMedia } from '../lib/media'
import { SFX, synth } from '../video/sfx'
import { createVideoProject, deleteVideoProject } from '../video/store'
import { clampTrim, clipFx, clipGain, clipLength, locate, overlayFx, segments, splitClip, totalDuration } from '../video/timeline'
import { VIDEO_FRAMES } from '../video/frames'
import type { VClip } from '../video/types'

const clip = (o: Partial<VClip> = {}): VClip => ({
  id: uid(), mediaId: 'm1', name: 'clip', duration: 10, width: 1080, height: 1920, hasAudio: true,
  in: 0, out: 10, speed: 1, volume: 1, fit: 'cover', enter: 'none', exit: 'none', animDuration: 0.5, ...o,
})

/** Minimal canvas text measurement for Node: every glyph is half the font size wide. */
beforeAll(() => {
  const ctx = {
    font: '10px x',
    measureText(t: string) { const px = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 10); return { width: t.length * px * 0.5 } },
  }
  ;(globalThis as unknown as { document: unknown }).document = { createElement: () => ({ getContext: () => ctx }), fonts: { load: async () => [] } }
})

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('timeline', () => {
  it('accounts for trim and speed', () => {
    const clips = [clip({ in: 2, out: 6 }), clip({ in: 0, out: 8, speed: 2 }), clip({ in: 1, out: 2, speed: 0.5 })]
    expect(clips.map(clipLength)).toEqual([4, 4, 2])
    expect(totalDuration(clips)).toBe(10)
    const segs = segments(clips)
    expect(segs.map((s) => s.start)).toEqual([0, 4, 8])
    // 5 s on the timeline = 1 s into the 2× clip = 2 s into its source.
    const at = locate(segs, 5)!
    expect(at.seg.index).toBe(1)
    expect(at.source).toBeCloseTo(2)
    // Slow motion: 9 s = 1 s into the 0.5× clip = 0.5 s after its in-point.
    expect(locate(segs, 9)!.source).toBeCloseTo(1.5)
  })

  it('splits a clip at the playhead into two halves that play the same', () => {
    const clips = [clip({ in: 1, out: 9, speed: 2, enter: 'fade', exit: 'zoom' })]
    const out = splitClip(clips, 2)!
    expect(out).toHaveLength(2)
    expect([out[0].in, out[0].out, out[1].in, out[1].out]).toEqual([1, 5, 5, 9])
    expect([out[0].enter, out[0].exit, out[1].enter, out[1].exit]).toEqual(['fade', 'none', 'none', 'zoom'])
    expect(totalDuration(out)).toBeCloseTo(totalDuration(clips))
    expect(splitClip(clips, 0.01)).toBeNull()
  })

  it('keeps trims inside the file and at least a moment long', () => {
    const c = clip({ duration: 5 })
    expect(clampTrim(c, -1, 9)).toEqual({ in: 0, out: 5 })
    expect(clampTrim(c, 3, 3)).toEqual({ in: 3, out: 3.2 })
  })

  it('animates clips in and out, and fades their sound with them', () => {
    const c = clip({ enter: 'fade', exit: 'fade-white', animDuration: 1 })
    expect(clipFx(c, 0, 10).alpha).toBe(0)
    expect(clipFx(c, 5, 10)).toEqual({ alpha: 1, scale: 1, dx: 0, white: 0, blur: 0 })
    expect(clipFx(c, 10, 10).white).toBe(1)
    expect(clipGain(c, 0, 10)).toBe(0)
    expect(clipGain(c, 5, 10)).toBe(1)
    expect(clipGain(c, 9.5, 10)).toBeCloseTo(0.5)
    expect(clipFx(clip({ enter: 'zoom', animDuration: 1 }), 0, 10).scale).toBeGreaterThan(1.1)
  })

  it('shows overlays only in their time range', () => {
    const o = { start: 2, end: 4, anim: 'fade' as const }
    expect(overlayFx(o, 1, 10).visible).toBe(false)
    expect(overlayFx(o, 2, 10).alpha).toBe(0)
    expect(overlayFx(o, 3, 10).alpha).toBe(1)
    expect(overlayFx(o, 5, 10).visible).toBe(false)
    expect(overlayFx({ start: 0, end: null, anim: 'pop' }, 10, 10).alpha).toBe(1)
  })
})

describe('sound effects', () => {
  it('synthesises every effect: right length, audible, no clipping, same every time', () => {
    expect(SFX.length).toBeGreaterThanOrEqual(12)
    for (const s of SFX) {
      const a = synth(s.id, 8000)
      expect(a.length, s.id).toBe(Math.ceil(s.length * 8000))
      let peak = 0
      for (const v of a) { expect(Number.isFinite(v), s.id).toBe(true); peak = Math.max(peak, Math.abs(v)) }
      expect(peak, s.id).toBeGreaterThan(0.5)
      expect(peak, s.id).toBeLessThanOrEqual(0.81)
      expect(synth(s.id, 8000)).toEqual(a)
    }
  })
})

describe('frames', () => {
  it('each frame has exactly one video window and keeps its text clear of Reel buttons', () => {
    const outside: string[] = []
    for (const f of VIDEO_FRAMES) {
      const els = f.build().elements
      expect(els.filter((e) => e.type === 'image' && e.slot?.label === 'Video'), f.id).toHaveLength(1)
      for (const e of els) {
        if (e.type !== 'text') continue
        if (e.y < 232 || e.y + e.h > 1920 - 412 || e.x < 56 || e.x + e.w > 1080 - 112) outside.push(`${f.id} “${e.text}” x${e.x} y${e.y} w${e.w} h${Math.round(e.h)}`)
      }
    }
    expect(outside).toEqual([])
  })
})

describe('video projects & storage', () => {
  it('keeps clips and music while a video uses them and frees them when it is deleted', async () => {
    await db.media.bulkAdd([
      { id: 'clip1', blob: new Blob(['v']), name: 'a.mp4', type: 'video/mp4', size: 1, origin: 'upload', createdAt: 0 },
      { id: 'song', blob: new Blob(['a']), name: 's.mp3', type: 'audio/mpeg', size: 1, origin: 'upload', createdAt: 0 },
    ])
    const id = await createVideoProject('reel')
    await db.videoProjects.update(id, {
      clips: [clip({ mediaId: 'clip1' })],
      music: { mediaId: 'song', name: 's.mp3', duration: 30, volume: 0.5, offset: 0, fadeOut: true },
    })
    expect(await isMediaReferenced('clip1')).toBe(true)
    expect(await isMediaReferenced('song')).toBe(true)
    expect(await releaseMedia(['clip1', 'song'])).toBe(0)
    await deleteVideoProject((await db.videoProjects.get(id))!)
    expect(await db.media.count()).toBe(0)
  })

  it('creates projects in the chosen shape', async () => {
    const v = (await db.videoProjects.get(await createVideoProject('feed-portrait')))!
    expect([v.width, v.height, v.clips.length]).toEqual([1080, 1350, 0])
  })
})
