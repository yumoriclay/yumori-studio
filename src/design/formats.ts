/**
 * Output formats. All sizes live here — nothing else hardcodes dimensions.
 * Safe areas are insets (px) where Instagram UI covers the content.
 */
export interface Format {
  id: string
  label: string
  group: 'Feed' | 'Story' | 'Reel' | 'Custom'
  width: number
  height: number
  /** Insets where the Instagram interface overlaps. */
  safe?: { top: number; bottom: number; left: number; right: number }
  /** Crop shown on the profile grid (centered), as width/height ratio. */
  gridCrop?: number
  note?: string
}

export const FORMATS: Format[] = [
  { id: 'feed-portrait', label: 'Feed · Portrait', group: 'Feed', width: 1080, height: 1350, gridCrop: 3 / 4, note: 'Best reach in the feed (4:5)' },
  { id: 'feed-square', label: 'Feed · Square', group: 'Feed', width: 1080, height: 1080, gridCrop: 3 / 4 },
  { id: 'feed-landscape', label: 'Feed · Landscape', group: 'Feed', width: 1080, height: 566 },
  { id: 'story', label: 'Story', group: 'Story', width: 1080, height: 1920, safe: { top: 250, bottom: 340, left: 64, right: 64 }, note: 'Keep text out of the top and bottom bands' },
  { id: 'reel-cover', label: 'Reel cover', group: 'Reel', width: 1080, height: 1920, safe: { top: 240, bottom: 420, left: 64, right: 120 }, gridCrop: 3 / 4, note: 'The profile grid shows the centre 3:4' },
]

export const CUSTOM_FORMAT_ID = 'custom'
export const MIN_SIZE = 100
export const MAX_SIZE = 4096

export function getFormat(id: string): Format | undefined {
  return FORMATS.find((f) => f.id === id)
}

export function formatLabel(id: string, w: number, h: number) {
  const f = getFormat(id)
  return f ? `${f.label} · ${f.width}×${f.height}` : `Custom · ${w}×${h}`
}

/** Grid-crop rectangle (centered) for the profile-grid preview. */
export function gridCropRect(w: number, h: number, ratio: number) {
  if (w / h > ratio) {
    const cw = h * ratio
    return { x: (w - cw) / 2, y: 0, w: cw, h }
  }
  const ch = w / ratio
  return { x: 0, y: (h - ch) / 2, w, h: ch }
}
