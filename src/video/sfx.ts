/**
 * YUMORI sound effects, synthesised in code (no recordings), so they are
 * original to this app and free to use in your videos.
 *
 * synth() returns mono samples in −1…1. It is pure maths, so the preview and
 * the MP4 export produce exactly the same sound.
 */

export interface SfxDef {
  id: string
  name: string
  group: 'Studio' | 'Cute' | 'Transitions'
  /** Length in seconds. */
  length: number
  emoji: string
}

export const SFX: SfxDef[] = [
  { id: 'typing', name: 'Keyboard typing', group: 'Studio', length: 1.6, emoji: '⌨️' },
  { id: 'click', name: 'Mouse click', group: 'Studio', length: 0.25, emoji: '🖱️' },
  { id: 'double-click', name: 'Double click', group: 'Studio', length: 0.4, emoji: '🖱️' },
  { id: 'shutter', name: 'Camera shutter', group: 'Studio', length: 0.45, emoji: '📷' },
  { id: 'squish', name: 'Clay squish', group: 'Studio', length: 0.5, emoji: '🫧' },
  { id: 'tape', name: 'Tape rip', group: 'Studio', length: 0.55, emoji: '🎀' },
  { id: 'pop', name: 'Bubble pop', group: 'Cute', length: 0.25, emoji: '🫧' },
  { id: 'sparkle', name: 'Sparkle', group: 'Cute', length: 1.2, emoji: '✨' },
  { id: 'ding', name: 'Ding', group: 'Cute', length: 1.4, emoji: '🔔' },
  { id: 'chime', name: 'Cute chime', group: 'Cute', length: 0.9, emoji: '💗' },
  { id: 'boing', name: 'Boing', group: 'Cute', length: 0.6, emoji: '🍄' },
  { id: 'tada', name: 'Ta-da!', group: 'Cute', length: 1.5, emoji: '🎉' },
  { id: 'whoosh', name: 'Whoosh', group: 'Transitions', length: 0.7, emoji: '💨' },
  { id: 'swish-up', name: 'Swish up', group: 'Transitions', length: 0.5, emoji: '⬆️' },
  { id: 'magic', name: 'Magic wand', group: 'Transitions', length: 1.3, emoji: '🪄' },
]

export const getSfx = (id: string) => SFX.find((s) => s.id === id)

/** Small deterministic random generator so every render sounds the same. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const TAU = Math.PI * 2

/** Adds a sine tone with an exponential decay envelope. */
function tone(out: Float32Array, sr: number, at: number, freq: number, dur: number, amp: number, opts: { decay?: number; attack?: number; glide?: number; vibrato?: number } = {}) {
  const start = Math.floor(at * sr)
  const n = Math.min(out.length - start, Math.floor(dur * sr))
  const attack = Math.max(1, Math.floor((opts.attack ?? 0.004) * sr))
  const decay = opts.decay ?? 6
  let phase = 0
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const f = freq * (opts.glide ? Math.pow(opts.glide, t / dur) : 1) * (1 + (opts.vibrato ?? 0) * Math.sin(TAU * 7 * t))
    phase += (TAU * f) / sr
    const env = Math.min(1, i / attack) * Math.exp(-decay * t)
    out[start + i] += Math.sin(phase) * amp * env
  }
}

/** Adds band-limited noise (one-pole low/high pass) with a decay envelope. */
function noise(out: Float32Array, sr: number, at: number, dur: number, amp: number, opts: { lp?: number; hp?: number; decay?: number; attack?: number; seed?: number; sweep?: [number, number] } = {}) {
  const start = Math.floor(at * sr)
  const n = Math.min(out.length - start, Math.floor(dur * sr))
  const r = rng(opts.seed ?? 1)
  const attack = Math.max(1, Math.floor((opts.attack ?? 0.002) * sr))
  const decay = opts.decay ?? 30
  let lp = 0
  let hpPrev = 0
  let hpOut = 0
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const cut = opts.sweep ? opts.sweep[0] + (opts.sweep[1] - opts.sweep[0]) * (i / n) : (opts.lp ?? 8000)
    const a = 1 - Math.exp((-TAU * cut) / sr)
    const x = r() * 2 - 1
    lp += a * (x - lp)
    let y = lp
    if (opts.hp) {
      const k = Math.exp((-TAU * opts.hp) / sr)
      hpOut = k * (hpOut + y - hpPrev)
      hpPrev = y
      y = hpOut
    }
    const env = opts.sweep
      ? Math.sin(Math.PI * Math.min(1, i / n)) // swell for whooshes
      : Math.min(1, i / attack) * Math.exp(-decay * t)
    out[start + i] += y * amp * env
  }
}

/** A short "tick" like a key or mouse button. */
function tick(out: Float32Array, sr: number, at: number, amp: number, seed: number, pitch = 1) {
  noise(out, sr, at, 0.03, amp, { lp: 6000 * pitch, hp: 900, decay: 180, seed })
  tone(out, sr, at, 190 * pitch, 0.04, amp * 0.5, { decay: 90 })
}

const NOTE = (semi: number) => 523.25 * Math.pow(2, semi / 12) // from C5

export function synth(id: string, sr = 48000): Float32Array<ArrayBuffer> {
  const def = getSfx(id)
  const out = new Float32Array(Math.ceil((def?.length ?? 0.5) * sr))
  switch (id) {
    case 'typing': {
      const r = rng(7)
      let t = 0.02
      let k = 0
      while (t < 1.45) {
        tick(out, sr, t, 0.55 + r() * 0.3, 11 + k, 0.8 + r() * 0.5)
        if (r() < 0.12) noise(out, sr, t + 0.01, 0.06, 0.25, { lp: 2500, hp: 200, decay: 60, seed: 99 + k }) // space bar thunk
        t += 0.06 + r() * 0.11
        k++
      }
      break
    }
    case 'click': tick(out, sr, 0.01, 0.9, 3, 1.3); tick(out, sr, 0.075, 0.5, 4, 1.1); break
    case 'double-click':
      tick(out, sr, 0.01, 0.9, 3, 1.3); tick(out, sr, 0.06, 0.45, 4, 1.1)
      tick(out, sr, 0.17, 0.9, 5, 1.3); tick(out, sr, 0.22, 0.45, 6, 1.1)
      break
    case 'shutter':
      noise(out, sr, 0.0, 0.08, 0.9, { lp: 7000, hp: 600, decay: 60, seed: 21 })
      tone(out, sr, 0.0, 120, 0.06, 0.5, { decay: 60 })
      noise(out, sr, 0.13, 0.12, 0.7, { lp: 5000, hp: 400, decay: 45, seed: 22 })
      tone(out, sr, 0.13, 95, 0.08, 0.4, { decay: 50 })
      break
    case 'squish':
      noise(out, sr, 0.0, 0.45, 0.8, { sweep: [400, 1600], seed: 31 })
      tone(out, sr, 0.02, 160, 0.35, 0.45, { decay: 8, glide: 0.6 })
      break
    case 'tape':
      for (let i = 0; i < 26; i++) noise(out, sr, 0.02 + i * 0.019, 0.025, 0.55, { lp: 9000, hp: 1500, decay: 140, seed: 40 + i })
      break
    case 'pop':
      tone(out, sr, 0.0, 950, 0.12, 0.9, { decay: 30, glide: 0.35, attack: 0.001 })
      noise(out, sr, 0.0, 0.02, 0.25, { lp: 4000, decay: 200, seed: 5 })
      break
    case 'sparkle':
      ;[12, 16, 19, 24, 28, 31].forEach((s, i) => tone(out, sr, i * 0.09, NOTE(s), 0.9, 0.32, { decay: 6 }))
      ;[0.05, 0.2, 0.33, 0.5].forEach((at, i) => tone(out, sr, at, NOTE(36 + i * 2), 0.4, 0.12, { decay: 12 }))
      break
    case 'ding':
      tone(out, sr, 0, 1318.5, 1.4, 0.6, { decay: 3.2 })
      tone(out, sr, 0, 2637, 1.0, 0.18, { decay: 5 })
      tone(out, sr, 0, 3520, 0.6, 0.08, { decay: 9 })
      break
    case 'chime':
      tone(out, sr, 0, NOTE(7), 0.5, 0.5, { decay: 7 })
      tone(out, sr, 0.14, NOTE(12), 0.75, 0.55, { decay: 5 })
      tone(out, sr, 0.14, NOTE(24), 0.5, 0.12, { decay: 8 })
      break
    case 'boing':
      tone(out, sr, 0, 180, 0.55, 0.8, { decay: 5, glide: 2.6, vibrato: 0.12 })
      break
    case 'tada':
      ;[0, 4, 7].forEach((s, i) => tone(out, sr, i * 0.08, NOTE(s), 0.4, 0.35, { decay: 9 }))
      ;[12, 16, 19, 24].forEach((s) => tone(out, sr, 0.3, NOTE(s), 1.2, 0.22, { decay: 2.6 }))
      break
    case 'whoosh': noise(out, sr, 0, 0.65, 0.9, { sweep: [300, 3500], seed: 61 }); break
    case 'swish-up':
      noise(out, sr, 0, 0.4, 0.6, { sweep: [800, 6000], seed: 62 })
      tone(out, sr, 0, 400, 0.4, 0.25, { decay: 4, glide: 3 })
      break
    case 'magic':
      noise(out, sr, 0, 0.5, 0.35, { sweep: [1500, 7000], seed: 63 })
      for (let i = 0; i < 9; i++) tone(out, sr, 0.05 + i * 0.07, NOTE(12 + [0, 4, 7, 11, 12, 16, 19, 23, 24][i]), 0.6, 0.2, { decay: 7 })
      break
  }
  // Normalise to a comfortable peak and soften the very end.
  let peak = 0
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]))
  const g = peak > 0 ? 0.8 / peak : 0
  const fadeN = Math.min(out.length, Math.floor(0.02 * sr))
  for (let i = 0; i < out.length; i++) {
    const tail = out.length - i < fadeN ? (out.length - i) / fadeN : 1
    out[i] *= g * tail
  }
  return out
}
