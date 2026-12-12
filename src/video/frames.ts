import type { BrandStyle } from '../db/types'
import { pagesFromTemplate } from '../design/store'
import { VH, W, artwork, body, border, deco, gradient, heading, logo, mask, page, pattern, photo, pill, script, shape, softShadow, type CollectionId, type TemplateDef } from '../design/templates/kit'
import type { ImageEl, Page } from '../design/types'

/**
 * YUMORI frames for videos. Each is a 1080×1920 layout with one "Video" window
 * (where the clips play) plus decorations drawn under and over it. Text stays
 * inside Instagram's Reel safe area. Frames are resized for feed videos.
 */

export interface VideoFrameDef {
  id: string
  name: string
  collection: CollectionId
  blurb: string
  build: () => Page
}

const video = (x: number, y: number, w: number, h: number, o: Partial<ImageEl> = {}) =>
  photo(x, y, w, h, { label: 'Video', name: 'Video window', ...o })

export const VIDEO_FRAMES: VideoFrameDef[] = [
  {
    id: 'vf-sweet-window', name: 'Sweet Window', collection: 'sweet', blurb: 'Pink dots, ribbon and a soft rounded window',
    build: () => page(pattern('background', 'accent', 'dots', 64), [
      script('behind the scenes', 70, 250, 880, { size: 84, align: 'center' }),
      video(100, 380, 880, 1120, { ...mask('rect', 64), ...border('surface', 18), ...softShadow }),
      deco('ribbon', 420, 320, 240, 'accent'),
      deco('flower', 60, 1420, 150, 'highlight', -12),
      deco('heart', 880, 1440, 110, 'accent', 10),
      logo(470, 1440, 140),
    ]),
  },
  {
    id: 'vf-sweet-corners', name: 'Cute Corners', collection: 'sweet', blurb: 'Full-screen video with little stickers in the corners',
    build: () => page(pattern('background', 'accent', 'dots', 64), [
      video(0, 0, W, VH),
      deco('ribbon', 70, 250, 170, 'accent', -14),
      deco('sparkle', 840, 270, 90, 'surface'),
      deco('flower', 70, 1380, 120, 'highlight', 8),
      heading('new piece ♡', 300, 1390, 480, { size: 44, align: 'center', paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary', 34, 14) }),
      logo(820, 1340, 130),
    ]),
  },
  {
    id: 'vf-sky-cloud', name: 'Cloud Dream', collection: 'sky', blurb: 'Lavender sky, arch window and floating clouds',
    build: () => page(gradient('accent2', 'sky', 0), [
      deco('sparkle', 110, 270, 80, 'surface'), deco('star', 880, 300, 64, 'highlight'),
      video(140, 360, 800, 1020, { ...mask('arch'), ...border('surface', 20), ...softShadow }),
      shape('cloud', 30, 1230, 470, 300, 'surface', softShadow),
      shape('cloud', 600, 1270, 420, 260, 'surface', softShadow),
      script('new & dreamy', 140, 1400, 800, { size: 76, align: 'center' }),
    ]),
  },
  {
    id: 'vf-sky-polaroid', name: 'Starry Polaroid', collection: 'sky', blurb: 'A tilted polaroid on a starry blue sky',
    build: () => page(gradient('sky', 'accent2', 180), [
      deco('star', 120, 260, 70, 'highlight'), deco('sparkle', 860, 250, 90, 'surface'), deco('star', 900, 1440, 60, 'highlight'),
      shape('rect', 120, 360, 840, 1100, 'surface', { radius: 18, rotation: -2, ...softShadow }),
      video(170, 410, 740, 860, { rotation: -2, ...mask('rect', 8) }),
      script('made by hand ♡', 170, 1310, 740, { size: 70, align: 'center', rotation: -2, paint: { color: '#8a5654', role: 'deep' } }),
    ]),
  },
  {
    id: 'vf-journal-note', name: 'Studio Notebook', collection: 'journal', blurb: 'Grid paper, washi tape and a handwritten note',
    build: () => page(pattern('surface', 'accent', 'grid', 60), [
      shape('rect', 90, 330, 900, 1160, 'background', { radius: 30, rotation: 1.5, ...softShadow }),
      video(130, 380, 820, 940, { ...mask('rect', 20), rotation: 1.5 }),
      deco('washi-lavender', 380, 320, 320, 'accent2', -4),
      script('day in the studio', 130, 1340, 820, { size: 72, align: 'center', rotation: 1.5 }),
      body('@yumoriclay', 130, 1430, 820, { size: 32, align: 'center' }),
    ]),
  },
  {
    id: 'vf-journal-film', name: 'Film Strip', collection: 'journal', blurb: 'Cocoa film strip with sprocket holes',
    build: () => page({ kind: 'solid', paint: { color: '#8a5654', role: 'deep' } }, [
      ...Array.from({ length: 12 }, (_, i) => shape('rect', 26, 120 + i * 145, 46, 70, 'surface', { radius: 10 })),
      ...Array.from({ length: 12 }, (_, i) => shape('rect', 1008, 120 + i * 145, 46, 70, 'surface', { radius: 10 })),
      video(100, 330, 880, 1090, mask('rect', 18)),
      script('little process', 100, 245, 860, { size: 70, align: 'center', paint: { color: '#fffaf6', role: 'surface' } }),
      heading('YUMORI CLAY', 100, 1450, 860, { size: 40, align: 'center', letterSpacing: 6, paint: { color: '#fffaf6', role: 'surface' } }),
    ]),
  },
  {
    id: 'vf-wonder-meadow', name: 'Mushroom Meadow', collection: 'wonderland', blurb: 'Video on top, a mushroom meadow underneath',
    build: () => page({ kind: 'solid', paint: { color: '#fdf4d4', role: 'highlight' } }, [
      video(0, 0, W, 1260),
      shape('cloud', -60, 1150, 1200, 260, 'fresh'),
      shape('rect', 0, 1300, W, 620, 'fresh'),
      deco('mushroom', 60, 1200, 200, 'accent', -8),
      deco('mushroom', 830, 1230, 170, 'accent2', 10),
      heading('a tiny clay world', 120, 1330, 840, { size: 64, align: 'center' }),
      script('watch till the end ♡', 120, 1420, 840, { size: 54, align: 'center' }),
    ]),
  },
  {
    id: 'vf-wonder-gingham', name: 'Gingham Picnic', collection: 'wonderland', blurb: 'Lavender gingham border and a peeking Yumori',
    build: () => page(pattern('accent2', 'surface', 'gingham', 70), [
      video(80, 260, 920, 1260, { ...mask('rect', 50), ...border('surface', 16) }),
      artwork('mascot', 680, 1360, 300, 200, 'Yumori peeking'),
      deco('heart', 90, 1430, 100, 'accent', -10),
      deco('star', 880, 270, 90, 'highlight', 12),
    ]),
  },
]

export const getVideoFrame = (id: string | null) => VIDEO_FRAMES.find((f) => f.id === id)

const asTemplate = (f: VideoFrameDef): TemplateDef => ({ id: f.id, name: f.name, category: 'Behind the Scenes', collection: f.collection, formats: ['reel-cover'], build: f.build })

/** Lays a frame out for a video format, with the brand style applied. */
export async function buildFrame(frameId: string, designFormat: string, style?: BrandStyle): Promise<Page | null> {
  const f = getVideoFrame(frameId)
  if (!f) return null
  const { pages } = await pagesFromTemplate(asTemplate(f), designFormat, style)
  return pages[0]
}

/** The frame's video window element. */
export const frameWindow = (p: Page | null) =>
  (p?.elements.find((e) => e.type === 'image' && e.slot?.label === 'Video') as ImageEl | undefined) ?? null
