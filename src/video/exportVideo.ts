import { db } from '../db/db'
import { compose, prepareLayers, releaseLayers, type FrameImage } from './compose'
import { synth } from './sfx'
import { clipGain, segments, totalDuration, type Segment } from './timeline'
import type { VideoProject } from './types'

/**
 * MP4 export with the browser's own hardware encoder (WebCodecs), driven by
 * Mediabunny. Both are loaded only here. Frames are decoded, composed and
 * encoded one at a time, so memory stays flat however long the video is.
 */

export type ExportQuality = 'standard' | 'high'
export interface VideoExportOptions {
  quality: ExportQuality
  fps?: number
  signal: AbortSignal
  onProgress: (fraction: number, stage: string) => void
}

const SAMPLE_RATE = 48000
let aacRegistered = false

export class ExportUnsupportedError extends Error {}

function aborted(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
}

export async function exportVideo(p: VideoProject, o: VideoExportOptions): Promise<Blob> {
  const fps = o.fps ?? 30
  const segs = segments(p.clips)
  const total = totalDuration(p.clips)
  if (!segs.length || total <= 0) throw new Error('Add at least one clip first.')
  o.onProgress(0, 'Getting ready…')
  const mb = await import('mediabunny')

  if (!(await mb.canEncodeVideo('avc', { width: p.width, height: p.height }))) {
    throw new ExportUnsupportedError('This browser cannot create MP4 (H.264) video. Please use a recent Chrome, Edge or Safari.')
  }
  const needsAudio = p.clips.some((c) => c.hasAudio && c.volume > 0) || p.sounds.length > 0 || !!p.music
  if (needsAudio && !(await mb.canEncodeAudio('aac'))) {
    // Some browsers (e.g. on Linux) have no AAC encoder: use the small WebAssembly one instead.
    if (!aacRegistered) {
      const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
      registerAacEncoder()
      aacRegistered = true
    }
  }
  aborted(o.signal)

  // 1. Sound: mix clip audio, sound effects and music into one track.
  const mix = needsAudio ? await mixAudio(p, segs, total, mb, o) : null
  aborted(o.signal)

  // 2. Video.
  const canvas = document.createElement('canvas')
  canvas.width = p.width
  canvas.height = p.height
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: false })!
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const videoSource = new mb.CanvasSource(canvas, {
    codec: 'avc',
    bitrate: o.quality === 'high' ? 12_000_000 : 6_000_000,
    keyFrameInterval: 2,
  })
  output.addVideoTrack(videoSource, { frameRate: fps })
  const audioSource = mix ? new mb.AudioBufferSource({ codec: 'aac', bitrate: 192_000 }) : null
  if (audioSource) output.addAudioTrack(audioSource)

  const layers = await prepareLayers(p, 1, 'full')
  let started = false
  try {
    await output.start()
    started = true
    let audioUntil = 0
    const feedAudio = async (until: number) => {
      if (!mix || !audioSource) return
      while (audioUntil < Math.min(until, total)) {
        const from = Math.round(audioUntil * SAMPLE_RATE)
        const to = Math.min(mix.length, Math.round(Math.min(audioUntil + 1, total) * SAMPLE_RATE))
        if (to <= from) break
        const chunk = new AudioBuffer({ length: to - from, numberOfChannels: mix.numberOfChannels, sampleRate: SAMPLE_RATE })
        for (let ch = 0; ch < mix.numberOfChannels; ch++) chunk.copyToChannel(mix.getChannelData(ch).subarray(from, to), ch)
        await audioSource.add(chunk)
        audioUntil = to / SAMPLE_RATE
      }
    }

    const totalFrames = Math.max(1, Math.round(total * fps))
    for (const seg of segs) {
      const first = Math.round(seg.start * fps)
      const last = Math.min(totalFrames, Math.round((seg.start + seg.length) * fps))
      if (last <= first) continue
      const m = await db.media.get(seg.clip.mediaId)
      if (!m) throw new Error(`The file for clip “${seg.clip.name}” is missing.`)
      const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(m.blob) })
      try {
        const track = await input.getPrimaryVideoTrack()
        if (!track) throw new Error(`“${seg.clip.name}” has no video track.`)
        // Decode no bigger than needed (saves memory with 4K phone videos).
        const need = Math.max(p.width, p.height) * 1.1
        const big = Math.max(track.displayWidth, track.displayHeight)
        const sink = new mb.CanvasSink(track, { poolSize: 2, ...(big > need ? { width: Math.round(track.displayWidth * need / big) } : {}) })
        const c = seg.clip
        function* stamps() {
          for (let f = first; f < last; f++) yield Math.min(c.out - 0.001, c.in + (f / fps - seg.start) * c.speed)
        }
        let f = first
        let lastFrame: FrameImage | null = null
        for await (const wc of sink.canvasesAtTimestamps(stamps())) {
          aborted(o.signal)
          if (wc) lastFrame = { image: wc.canvas, width: wc.canvas.width, height: wc.canvas.height }
          const t = f / fps
          const held = lastFrame
          compose(ctx, p, layers, segs, total, t, (s: Segment) => (s === seg ? held : null), 1)
          await videoSource.add(t, 1 / fps)
          await feedAudio(t + 1)
          f++
          if (f % 5 === 0) o.onProgress(0.1 + 0.88 * (f / totalFrames), `Rendering video… ${Math.round((f / totalFrames) * 100)}%`)
          if (f >= last) break
        }
      } finally {
        input.dispose()
      }
    }
    await feedAudio(total + 1)
    o.onProgress(0.99, 'Finishing the MP4…')
    await output.finalize()
    o.onProgress(1, 'Done')
    return new Blob([target.buffer!], { type: 'video/mp4' })
  } catch (e) {
    if (started) await output.cancel().catch(() => undefined)
    throw e
  } finally {
    releaseLayers(layers)
    canvas.width = canvas.height = 0
  }
}

type Engine = typeof import('mediabunny')

/** Mixes everything you hear into one stereo track (rendered offline, faster than real time). */
async function mixAudio(p: VideoProject, segs: Segment[], total: number, mb: Engine, o: VideoExportOptions): Promise<AudioBuffer | null> {
  o.onProgress(0.02, 'Mixing sound…')
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(total * SAMPLE_RATE)), SAMPLE_RATE)
  let any = false

  for (const seg of segs) {
    const c = seg.clip
    if (!c.hasAudio || c.volume <= 0) continue
    aborted(o.signal)
    const buf = await decodeClipAudio(mb, c.mediaId, c.in, c.out)
    if (!buf) continue
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = c.speed
    const g = ctx.createGain()
    // Follow the clip's fades.
    const steps = 24
    g.gain.setValueAtTime(clipGain(c, 0, seg.length), seg.start)
    for (let i = 1; i <= steps; i++) {
      const local = (seg.length * i) / steps
      g.gain.linearRampToValueAtTime(clipGain(c, Math.min(local, seg.length - 1e-3), seg.length), seg.start + local)
    }
    src.connect(g).connect(ctx.destination)
    src.start(seg.start, 0, c.out - c.in)
    any = true
  }

  for (const s of p.sounds) {
    if (s.at >= total) continue
    const data = synth(s.effect, SAMPLE_RATE)
    if (!data.length) continue
    const b = ctx.createBuffer(1, data.length, SAMPLE_RATE)
    b.copyToChannel(data, 0)
    const src = ctx.createBufferSource()
    src.buffer = b
    const g = ctx.createGain()
    g.gain.value = s.volume
    src.connect(g).connect(ctx.destination)
    src.start(Math.max(0, s.at))
    any = true
  }

  if (p.music) {
    const m = await db.media.get(p.music.mediaId)
    if (m) {
      const music = await ctx.decodeAudioData(await m.blob.arrayBuffer())
      const src = ctx.createBufferSource()
      src.buffer = music
      const g = ctx.createGain()
      g.gain.setValueAtTime(p.music.volume, 0)
      if (p.music.fadeOut && total > 2) {
        g.gain.setValueAtTime(p.music.volume, total - 2)
        g.gain.linearRampToValueAtTime(0, total)
      }
      src.connect(g).connect(ctx.destination)
      if (p.music.offset < music.duration) { src.start(0, p.music.offset); any = true }
    }
  }
  if (!any) return null
  o.onProgress(0.06, 'Mixing sound…')
  const out = await ctx.startRendering()
  o.onProgress(0.1, 'Rendering video…')
  return out
}

/** Decodes the trimmed part of a clip's sound into one AudioBuffer. */
async function decodeClipAudio(mb: Engine, mediaId: string, from: number, to: number): Promise<AudioBuffer | null> {
  const m = await db.media.get(mediaId)
  if (!m) return null
  const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(m.blob) })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track || !(await track.canDecode())) return null
    const sink = new mb.AudioBufferSink(track)
    let out: AudioBuffer | null = null
    for await (const { buffer, timestamp } of sink.buffers(from, to)) {
      if (!out) {
        out = new AudioBuffer({ length: Math.max(1, Math.ceil((to - from) * buffer.sampleRate)), numberOfChannels: Math.min(2, buffer.numberOfChannels), sampleRate: buffer.sampleRate })
      }
      const offset = Math.round((timestamp - from) * buffer.sampleRate)
      for (let ch = 0; ch < out.numberOfChannels; ch++) {
        let data = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1))
        let at = offset
        if (at < 0) { data = data.subarray(-at); at = 0 }
        if (at >= out.length) break
        out.copyToChannel(data.subarray(0, out.length - at), ch, at)
      }
    }
    return out
  } finally {
    input.dispose()
  }
}
