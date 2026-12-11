/**
 * Built-in decorative illustrations, in the YUMORI CLAY logo style
 * (cocoa outlines, soft pastel fills).
 *
 * The first eight are ported 1:1 from the website's Decor.tsx so both apps
 * share the same hand-drawn set. They are plain SVG strings so they can be
 * shown in the UI, stored as brand assets and (Phase 2) drawn on the canvas.
 */
const COCOA = '#ab706d'

export type DecorId =
  | 'flower' | 'sparkle' | 'star' | 'heart' | 'ribbon' | 'leaf' | 'cloud' | 'mushroom'
  | 'washi-pink' | 'washi-lavender' | 'label-tag'

interface DecorDef {
  name: string
  kind: 'sticker' | 'illustration' | 'element'
  fill: string
  svg: (fill: string) => string
}

const wrap = (viewBox: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`

export const DECOR: Record<DecorId, DecorDef> = {
  flower: {
    name: 'Logo Blossom', kind: 'sticker', fill: '#f4b2b2',
    svg: (f) => wrap('0 0 40 40',
      `<g stroke="${COCOA}" stroke-width="2" fill="${f}">${[0, 72, 144, 216, 288]
        .map((r) => `<ellipse cx="20" cy="10.5" rx="7" ry="8" transform="rotate(${r} 20 20)"/>`).join('')}</g>` +
      `<circle cx="20" cy="20" r="6.5" fill="${f}"/><circle cx="20" cy="20" r="4" fill="#f8e46c" stroke="${COCOA}" stroke-width="1.8"/>`),
  },
  sparkle: {
    name: 'Twinkle Sparkle', kind: 'sticker', fill: '#f4b2b2',
    svg: (f) => wrap('0 0 40 40',
      `<path d="M20 3 C21.5 14 26 18.5 37 20 C26 21.5 21.5 26 20 37 C18.5 26 14 21.5 3 20 C14 18.5 18.5 14 20 3Z" fill="${f}" stroke="${COCOA}" stroke-width="2" stroke-linejoin="round"/>`),
  },
  star: {
    name: 'Soft Star', kind: 'sticker', fill: '#fbe7a1',
    svg: (f) => wrap('0 0 40 40',
      `<path d="M20 4.5l4.6 9.6 10.4 1.4-7.6 7.3 1.9 10.4L20 28.2l-9.3 5 1.9-10.4L5 15.5l10.4-1.4z" fill="${f}" stroke="${COCOA}" stroke-width="2.2" stroke-linejoin="round"/>`),
  },
  heart: {
    name: 'Puffy Heart', kind: 'sticker', fill: '#f8bbb9',
    svg: (f) => wrap('0 0 40 40',
      `<path d="M20 34 C8 26 4 19.5 4 13.8 4 9 7.8 5.5 12.3 5.5 15.6 5.5 18.4 7.4 20 10.2 21.6 7.4 24.4 5.5 27.7 5.5 32.2 5.5 36 9 36 13.8 36 19.5 32 26 20 34Z" fill="${f}" stroke="${COCOA}" stroke-width="2.2" stroke-linejoin="round"/>` +
      `<ellipse cx="12" cy="12.5" rx="2.6" ry="1.6" fill="#fff" opacity=".7" transform="rotate(-30 12 12.5)"/>`),
  },
  ribbon: {
    name: 'Logo Ribbon', kind: 'sticker', fill: '#fbd3d2',
    svg: (f) => wrap('0 0 60 36',
      `<g stroke="${COCOA}" stroke-width="2.4" stroke-linejoin="round" fill="${f}"><path d="M30 18 C22 6 8 2 5 9 C2 16 4 28 12 29 C19 30 26 24 30 18Z"/><path d="M30 18 C38 6 52 2 55 9 C58 16 56 28 48 29 C41 30 34 24 30 18Z"/><circle cx="30" cy="18" r="5" fill="#fff4f1"/></g>` +
      `<path d="M14 15 C19 15 23 17 25 18 M46 15 C41 15 37 17 35 18" stroke="#ef9f9f" stroke-width="2.4" stroke-linecap="round" fill="none"/>`),
  },
  leaf: {
    name: 'Leaf Sprig', kind: 'illustration', fill: '#cfe3c6',
    svg: (f) => wrap('0 0 40 40',
      `<path d="M8 34 C10 18 20 8 34 6 C33 20 24 31 8 34Z" fill="${f}" stroke="${COCOA}" stroke-width="2" stroke-linejoin="round"/><path d="M9 33 C16 24 22 18 30 11" stroke="${COCOA}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`),
  },
  cloud: {
    name: 'Puffy Cloud', kind: 'illustration', fill: '#ffffff',
    svg: (f) => wrap('0 0 64 40',
      `<path d="M14 34 C6 34 4 24 11 22 C10 13 20 9 26 14 C29 5 44 5 46 15 C55 13 60 22 55 28 C59 33 54 36 50 34 Z" fill="${f}" stroke="${COCOA}" stroke-width="2" stroke-linejoin="round"/>`),
  },
  mushroom: {
    name: 'Tiny Mushroom', kind: 'illustration', fill: '#f4b2b2',
    svg: (f) => wrap('0 0 40 40',
      `<path d="M15 22 L14 33 C14 36 26 36 26 33 L25 22 Z" fill="#fff6ea" stroke="${COCOA}" stroke-width="2" stroke-linejoin="round"/>` +
      `<path d="M4 22 C4 9 36 9 36 22 C30 25 10 25 4 22 Z" fill="${f}" stroke="${COCOA}" stroke-width="2" stroke-linejoin="round"/>` +
      `<circle cx="13" cy="16" r="2.2" fill="#fffaf6"/><circle cx="22" cy="13" r="2.6" fill="#fffaf6"/><circle cx="29" cy="18" r="1.8" fill="#fffaf6"/>`),
  },
  'washi-pink': {
    name: 'Washi Tape · Pink', kind: 'element', fill: '#f8bbb9',
    svg: (f) => wrap('0 0 120 32',
      `<defs><pattern id="w" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="12" fill="#fff" opacity=".45"/></pattern></defs>` +
      `<path d="M4 2 L116 4 L119 16 L115 30 L5 29 L1 16 Z" fill="${f}" opacity=".9"/><path d="M4 2 L116 4 L119 16 L115 30 L5 29 L1 16 Z" fill="url(#w)"/>`),
  },
  'washi-lavender': {
    name: 'Washi Tape · Lavender', kind: 'element', fill: '#d9d0f0',
    svg: (f) => wrap('0 0 120 32',
      `<path d="M3 3 L117 1 L119 15 L116 30 L4 31 L1 16 Z" fill="${f}" opacity=".9"/>` +
      Array.from({ length: 9 }, (_, i) => `<circle cx="${10 + i * 12.5}" cy="16" r="2.4" fill="#fff" opacity=".75"/>`).join('')),
  },
  'label-tag': {
    name: 'Stitched Label', kind: 'element', fill: '#fffaf6',
    svg: (f) => wrap('0 0 160 64',
      `<rect x="3" y="3" width="154" height="58" rx="16" fill="${f}" stroke="${COCOA}" stroke-width="2.4"/>` +
      `<rect x="10" y="10" width="140" height="44" rx="11" fill="none" stroke="${COCOA}" stroke-width="1.6" stroke-dasharray="5 4" opacity=".6"/>`),
  },
}

export const DECOR_IDS = Object.keys(DECOR) as DecorId[]

export function decorSvg(id: DecorId, fill?: string): string {
  const d = DECOR[id]
  return d.svg(fill ?? d.fill)
}

export function decorDataUrl(id: DecorId, fill?: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(decorSvg(id, fill))}`
}
