import type { ID } from '../db/types'
import type { DesignElement, Page } from '../design/types'

/**
 * Video Studio data model. Clips point at the original uploaded files (never
 * modified); trimming, speed and effects are instructions applied at preview
 * and export time.
 */

export interface VideoFormat {
  id: string
  label: string
  width: number
  height: number
  /** Where Instagram's interface covers the video. */
  safe?: { top: number; bottom: number; left: number; right: number }
  /** Design format used to lay out frame templates. */
  designFormat: string
}

export const VIDEO_FORMATS: VideoFormat[] = [
  { id: 'reel', label: 'Reel · 9:16', width: 1080, height: 1920, safe: { top: 240, bottom: 420, left: 64, right: 120 }, designFormat: 'reel-cover' },
  { id: 'story', label: 'Story · 9:16', width: 1080, height: 1920, safe: { top: 250, bottom: 340, left: 64, right: 64 }, designFormat: 'story' },
  { id: 'feed-portrait', label: 'Feed · 4:5', width: 1080, height: 1350, designFormat: 'feed-portrait' },
  { id: 'feed-square', label: 'Feed · Square', width: 1080, height: 1080, designFormat: 'feed-square' },
]
export const getVideoFormat = (id: string) => VIDEO_FORMATS.find((f) => f.id === id) ?? VIDEO_FORMATS[0]

/** How a clip appears or disappears. */
export type ClipAnim = 'none' | 'fade' | 'fade-white' | 'zoom' | 'slide' | 'blur'
export const CLIP_ANIMS: { id: ClipAnim; label: string }[] = [
  { id: 'none', label: 'None (cut)' },
  { id: 'fade', label: 'Fade' },
  { id: 'fade-white', label: 'Fade to white' },
  { id: 'zoom', label: 'Soft zoom' },
  { id: 'slide', label: 'Slide' },
  { id: 'blur', label: 'Dreamy blur' },
]

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4] as const

export interface VClip {
  id: ID
  mediaId: ID
  name: string
  /** Length of the source file, seconds. */
  duration: number
  width: number
  height: number
  hasAudio: boolean
  /** Trim: part of the source used, seconds. */
  in: number
  out: number
  /** Playback speed (0.25–4). */
  speed: number
  /** 0–1. */
  volume: number
  fit: 'cover' | 'contain'
  enter: ClipAnim
  exit: ClipAnim
  /** Length of enter/exit animations, seconds. */
  animDuration: number
}

/** How a sticker or text overlay appears. */
export type OverlayAnim = 'none' | 'fade' | 'pop' | 'rise' | 'wiggle'
export const OVERLAY_ANIMS: { id: OverlayAnim; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade' },
  { id: 'pop', label: 'Pop' },
  { id: 'rise', label: 'Float up' },
  { id: 'wiggle', label: 'Wiggle' },
]

export interface VOverlay {
  id: ID
  el: DesignElement
  /** Visible from/to, seconds on the timeline. end = null: until the end. */
  start: number
  end: number | null
  anim: OverlayAnim
}

export interface VSound {
  id: ID
  effect: string
  /** Seconds on the timeline. */
  at: number
  volume: number
}

export interface VMusic {
  mediaId: ID
  name: string
  duration: number
  volume: number
  /** Where in the song to start, seconds. */
  offset: number
  fadeOut: boolean
}

export interface VFrame {
  /** Built-in frame template id, or null for a plain full-screen video. */
  templateId: string | null
  /** Frame artwork laid out for the project format. Contains one "Video" window element. */
  page: Page | null
}

export interface VideoExportRecord {
  at: number
  width: number
  height: number
  duration: number
  fileName: string
}

export interface VideoProject {
  id: ID
  name: string
  formatId: string
  width: number
  height: number
  clips: VClip[]
  frame: VFrame
  overlays: VOverlay[]
  sounds: VSound[]
  music: VMusic | null
  /** Colour shown behind letterboxed clips and fades. */
  background: string
  thumb?: Blob
  exports: VideoExportRecord[]
  favorite: boolean
  createdAt: number
  updatedAt: number
}

/** Fields that undo/redo and saving deal with. */
export type VideoDoc = Pick<VideoProject, 'name' | 'clips' | 'frame' | 'overlays' | 'sounds' | 'music' | 'background' | 'formatId' | 'width' | 'height'>
