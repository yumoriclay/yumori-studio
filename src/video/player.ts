import { db } from '../db/db'
import type { ID } from '../db/types'
import { compose, type FrameImage, type Prepared } from './compose'
import { synth } from './sfx'
import { clipGain, locate, segments, totalDuration, type Segment } from './timeline'
import type { VideoProject } from './types'

/**
 * Real-time preview. Each source file gets one <video> element; the player
 * keeps the right one playing at the right speed and composites it with the
 * frame and overlays onto the preview canvas. Sound effects use Web Audio;
 * music plays from an <audio> element.
 */
export class VideoPlayer {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private project: VideoProject | null = null
  private layers: Prepared | null = null
  private segs: Segment[] = []
  private total = 0
  private videos = new Map<ID, HTMLVideoElement>()
  private urls: string[] = []
  private raf = 0
  private startWall = 0
  private startT = 0
  private active: HTMLVideoElement | null = null
  private audioCtx: AudioContext | null = null
  private sfxNodes: AudioBufferSourceNode[] = []
  private sfxCache = new Map<string, AudioBuffer>()
  private music: HTMLAudioElement | null = null
  private musicId: ID | null = null
  private destroyed = false
  time = 0
  playing = false
  onTime?: (t: number) => void
  onPlayState?: (playing: boolean) => void

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })!
  }

  get duration() { return this.total }

  /** Call whenever the project or its prepared layers change. */
  async setProject(p: VideoProject, layers: Prepared) {
    const soundsChanged = this.playing && JSON.stringify([this.project?.sounds, this.project?.music]) !== JSON.stringify([p.sounds, p.music])
    this.project = p
    this.layers = layers
    this.segs = segments(p.clips)
    this.total = totalDuration(p.clips)
    if (this.time > this.total) this.time = this.total
    await this.ensureMedia(p)
    if (this.destroyed) return
    if (soundsChanged) { this.stopSounds(); this.startSounds() }
    if (!this.playing) this.seek(this.time)
  }

  private async ensureMedia(p: VideoProject) {
    for (const c of p.clips) {
      if (this.videos.has(c.mediaId)) continue
      const m = await db.media.get(c.mediaId)
      if (!m || this.destroyed) continue
      const v = document.createElement('video')
      const url = URL.createObjectURL(m.blob)
      this.urls.push(url)
      v.src = url
      v.preload = 'auto'
      v.playsInline = true
      v.muted = false
      ;(v as HTMLVideoElement & { preservesPitch?: boolean }).preservesPitch = false // match the export
      v.addEventListener('seeked', () => { if (!this.playing) this.draw() })
      v.addEventListener('loadeddata', () => { if (!this.playing) this.draw() })
      this.videos.set(c.mediaId, v)
    }
    if (p.music?.mediaId !== this.musicId) {
      this.music?.pause()
      this.music = null
      this.musicId = p.music?.mediaId ?? null
      if (p.music) {
        const m = await db.media.get(p.music.mediaId)
        if (m) {
          const url = URL.createObjectURL(m.blob)
          this.urls.push(url)
          this.music = new Audio(url)
          this.music.preload = 'auto'
        }
      }
    }
  }

  private frameFor = (seg: Segment): FrameImage | null => {
    const v = this.videos.get(seg.clip.mediaId)
    if (!v || v.readyState < 2) return null
    return { image: v, width: v.videoWidth, height: v.videoHeight }
  }

  draw() {
    const p = this.project
    if (!p || !this.layers) return
    const scale = this.canvas.width / p.width
    compose(this.ctx, p, this.layers, this.segs, this.total, this.time, this.frameFor, scale)
  }

  seek(t: number) {
    this.time = Math.max(0, Math.min(this.total, t))
    if (this.playing) { this.pause(); this.play(); return }
    const at = locate(this.segs, this.time)
    if (at) {
      const v = this.videos.get(at.seg.clip.mediaId)
      if (v && Math.abs(v.currentTime - at.source) > 0.01) v.currentTime = at.source
    }
    this.draw()
    this.onTime?.(this.time)
  }

  play() {
    if (!this.project || !this.total) return
    if (this.time >= this.total - 0.05) this.time = 0
    this.playing = true
    this.startWall = performance.now()
    this.startT = this.time
    this.active = null
    this.startSounds()
    this.onPlayState?.(true)
    const tick = () => {
      if (!this.playing) return
      this.time = this.startT + (performance.now() - this.startWall) / 1000
      if (this.time >= this.total) {
        this.time = this.total
        this.draw()
        this.pause()
        this.onTime?.(this.time)
        return
      }
      this.sync()
      this.draw()
      this.onTime?.(this.time)
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  /** Keeps the current clip's <video> at the right place, speed and volume. */
  private sync() {
    const at = locate(this.segs, this.time)
    if (!at) return
    const c = at.seg.clip
    const v = this.videos.get(c.mediaId)
    if (!v) return
    if (this.active !== v) {
      this.active?.pause()
      this.active = v
      v.currentTime = at.source
    } else if (Math.abs(v.currentTime - at.source) > 0.3) {
      v.currentTime = at.source
    }
    if (v.playbackRate !== c.speed) v.playbackRate = c.speed
    const g = c.hasAudio ? clipGain(c, at.local, at.seg.length) : 0
    v.muted = g <= 0.001
    v.volume = Math.min(1, g)
    if (v.paused) v.play().catch(() => { /* autoplay blocked: keeps drawing frames */ })
    const m = this.project?.music
    if (this.music && m) {
      const fade = m.fadeOut ? Math.min(1, (this.total - this.time) / 2) : 1
      this.music.volume = Math.max(0, Math.min(1, m.volume * fade))
    }
  }

  pause() {
    this.playing = false
    cancelAnimationFrame(this.raf)
    for (const v of this.videos.values()) v.pause()
    this.active = null
    this.stopSounds()
    this.onPlayState?.(false)
  }

  private startSounds() {
    const p = this.project
    if (!p) return
    if (p.sounds.length) {
      this.audioCtx ??= new AudioContext()
      const ctx = this.audioCtx
      void ctx.resume()
      for (const s of p.sounds) {
        const buf = this.sfxBuffer(s.effect)
        if (!buf || s.at + buf.duration < this.time) continue
        const src = ctx.createBufferSource()
        src.buffer = buf
        const g = ctx.createGain()
        g.gain.value = s.volume
        src.connect(g).connect(ctx.destination)
        const wait = s.at - this.time
        src.start(ctx.currentTime + Math.max(0, wait), Math.max(0, -wait))
        this.sfxNodes.push(src)
      }
    }
    const m = p.music
    if (this.music && m) {
      const at = m.offset + this.time
      if (!m.duration || at < m.duration) {
        this.music.currentTime = at
        this.music.volume = Math.min(1, m.volume)
        this.music.play().catch(() => undefined)
      }
    }
  }

  private stopSounds() {
    for (const n of this.sfxNodes) { try { n.stop() } catch { /* already ended */ } }
    this.sfxNodes = []
    this.music?.pause()
  }

  /** Plays one effect right away (for the sound picker). */
  preview(effect: string, volume = 1) {
    this.audioCtx ??= new AudioContext()
    const ctx = this.audioCtx
    void ctx.resume()
    const buf = this.sfxBuffer(effect)
    if (!buf) return
    const src = ctx.createBufferSource()
    src.buffer = buf
    const g = ctx.createGain()
    g.gain.value = volume
    src.connect(g).connect(ctx.destination)
    src.start()
  }

  private sfxBuffer(id: string) {
    const ctx = this.audioCtx
    if (!ctx) return null
    let b = this.sfxCache.get(id)
    if (!b) {
      const data = synth(id, ctx.sampleRate)
      b = ctx.createBuffer(1, data.length, ctx.sampleRate)
      b.copyToChannel(data, 0)
      this.sfxCache.set(id, b)
    }
    return b
  }

  /** A full-quality still of the current moment (for Reel covers). */
  /** The bare video picture at the playhead, at its original size (no frame, stickers or text). */
  rawSnapshot(): HTMLCanvasElement | null {
    const at = locate(this.segs, this.time)
    const f = at && this.frameFor(at.seg)
    if (!f || !f.width) return null
    const c = document.createElement('canvas')
    c.width = f.width
    c.height = f.height
    c.getContext('2d')!.drawImage(f.image, 0, 0)
    return c
  }

  snapshot(): HTMLCanvasElement | null {
    const p = this.project
    if (!p || !this.layers) return null
    const c = document.createElement('canvas')
    c.width = p.width
    c.height = p.height
    compose(c.getContext('2d')!, p, this.layers, this.segs, this.total, this.time, this.frameFor, 1)
    return c
  }

  destroy() {
    this.destroyed = true
    this.pause()
    for (const v of this.videos.values()) { v.removeAttribute('src'); v.load() }
    this.videos.clear()
    for (const u of this.urls) URL.revokeObjectURL(u)
    this.urls = []
    this.music = null
    void this.audioCtx?.close()
    this.audioCtx = null
  }
}
