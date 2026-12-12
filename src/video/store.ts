import { unlinkVideo } from '../content/store'
import { db, uid } from '../db/db'
import type { ID } from '../db/types'
import { MediaError, formatBytes, pagesMediaIds, releaseMedia } from '../lib/media'
import type { VClip, VideoProject } from './types'
import { getVideoFormat } from './types'

/** Videos are kept byte-for-byte; very large files make the browser's storage struggle. */
export const MAX_VIDEO_BYTES = 1024 ** 3
export const MAX_AUDIO_BYTES = 100 * 1024 ** 2
const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv)$/i
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i

export const isVideoFile = (f: File) => f.type.startsWith('video/') || VIDEO_EXT.test(f.name)
export const isAudioFile = (f: File) => f.type.startsWith('audio/') || AUDIO_EXT.test(f.name)

/** The video engine (Mediabunny) is only downloaded when the Video Studio needs it. */
export const loadEngine = () => import('mediabunny')

export async function createVideoProject(formatId: string, name = 'Untitled video'): Promise<ID> {
  const f = getVideoFormat(formatId)
  const now = Date.now()
  const p: VideoProject = {
    id: uid(), name, formatId: f.id, width: f.width, height: f.height,
    clips: [], frame: { templateId: null, page: null }, overlays: [], sounds: [], music: null,
    background: '#fdf2ea', exports: [], favorite: false, createdAt: now, updatedAt: now,
  }
  await db.videoProjects.add(p)
  return p.id
}

export function projectMediaIds(p: Pick<VideoProject, 'clips' | 'music' | 'overlays' | 'frame'>): ID[] {
  const ids = new Set<ID>(p.clips.map((c) => c.mediaId))
  if (p.music) ids.add(p.music.mediaId)
  for (const o of p.overlays) if (o.el.type === 'image' && o.el.mediaId) ids.add(o.el.mediaId)
  if (p.frame.page) for (const id of pagesMediaIds([p.frame.page])) ids.add(id)
  return [...ids]
}

export async function deleteVideoProject(p: VideoProject) {
  await db.videoProjects.delete(p.id)
  await unlinkVideo(p.id)
  // Only clips no other project, design or product uses are removed.
  await releaseMedia(projectMediaIds(p))
}

export async function duplicateVideoProject(p: VideoProject, name = `${p.name} (copy)`) {
  const now = Date.now()
  const copy: VideoProject = { ...structuredClone(p), id: uid(), name, exports: [], favorite: false, createdAt: now, updatedAt: now }
  await db.videoProjects.add(copy)
  return copy
}

/**
 * Reads a video's length, size and audio, makes a poster image, and stores the
 * original file unchanged. Throws a friendly error when the browser can't decode it.
 */
export async function addVideoFile(file: File): Promise<{ mediaId: ID; clip: Omit<VClip, 'id'> }> {
  if (!isVideoFile(file)) throw new MediaError(`"${file.name}" is not a video (MP4, MOV, WebM).`)
  if (file.size > MAX_VIDEO_BYTES) throw new MediaError(`"${file.name}" is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_VIDEO_BYTES)} per video — trim it on your phone first.`)
  const mb = await loadEngine()
  const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(file) })
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null)
    if (!track) throw new MediaError(`"${file.name}" has no video this browser can read.`)
    if (!(await track.canDecode())) {
      throw new MediaError(`This browser can't decode "${file.name}" (${track.codec ?? 'unknown codec'}). On iPhone, set Camera → Formats → Most Compatible, or try Safari/Chrome.`)
    }
    const duration = await input.computeDuration()
    if (!(duration > 0.1)) throw new MediaError(`"${file.name}" seems to be empty.`)
    const audio = await input.getPrimaryAudioTrack().catch(() => null)
    const hasAudio = !!audio && (await audio.canDecode().catch(() => false))
    const width = track.displayWidth
    const height = track.displayHeight
    // Poster frame for the timeline and lists.
    let thumb: Blob | undefined
    try {
      const sink = new mb.CanvasSink(track, { width: Math.min(360, width), poolSize: 0 })
      const wc = await sink.getCanvas(Math.min(0.5, duration / 3))
      if (wc) thumb = await toWebp(wc.canvas)
    } catch { /* poster is optional */ }
    const mediaId = uid()
    await db.media.add({
      id: mediaId, blob: file, thumb, name: file.name, type: file.type || 'video/mp4', size: file.size,
      width, height, duration, origin: 'upload', createdAt: Date.now(),
    })
    return {
      mediaId,
      clip: {
        mediaId, name: file.name.replace(/\.[^.]+$/, ''), duration, width, height, hasAudio,
        in: 0, out: duration, speed: 1, volume: hasAudio ? 1 : 0, fit: 'cover', enter: 'none', exit: 'none', animDuration: 0.5,
      },
    }
  } finally {
    input.dispose()
  }
}

async function toWebp(c: HTMLCanvasElement | OffscreenCanvas): Promise<Blob | undefined> {
  if ('convertToBlob' in c) return c.convertToBlob({ type: 'image/webp', quality: 0.8 })
  return new Promise((r) => c.toBlob((b) => r(b ?? undefined), 'image/webp', 0.8))
}

/** Stores your own music file (unchanged) and reads its length. */
export async function addAudioFile(file: File): Promise<{ mediaId: ID; duration: number }> {
  if (!isAudioFile(file)) throw new MediaError(`"${file.name}" is not an audio file (MP3, M4A, WAV, OGG).`)
  if (file.size > MAX_AUDIO_BYTES) throw new MediaError(`"${file.name}" is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_AUDIO_BYTES)}.`)
  const url = URL.createObjectURL(file)
  try {
    const duration = await new Promise<number>((resolve, reject) => {
      const a = new Audio()
      a.preload = 'metadata'
      a.onloadedmetadata = () => resolve(a.duration)
      a.onerror = () => reject(new MediaError(`This browser can't play "${file.name}".`))
      a.src = url
    })
    const mediaId = uid()
    await db.media.add({ id: mediaId, blob: file, name: file.name, type: file.type || 'audio/mpeg', size: file.size, duration, origin: 'upload', createdAt: Date.now() })
    return { mediaId, duration: Number.isFinite(duration) ? duration : 0 }
  } finally {
    URL.revokeObjectURL(url)
  }
}
