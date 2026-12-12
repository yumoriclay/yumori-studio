import type { BrandStyle } from '../db/types'
import type { Background, ColorRole, DesignElement, FontRole, Page, Paint } from './types'

/** Default role → palette color name, matching the YUMORI CLAY Classic style. */
export const DEFAULT_ROLE_NAMES: Record<ColorRole, string> = {
  background: 'Cream', surface: 'Paper', primary: 'Cocoa', deep: 'Cocoa Deep', text: 'Ink',
  accent: 'Blush', accent2: 'Lavender', highlight: 'Butter', sky: 'Soft Blue', fresh: 'Mint',
}
export const FALLBACK_HEX: Record<ColorRole, string> = {
  background: '#fdf2ea', surface: '#fffaf6', primary: '#ab706d', deep: '#8a5654', text: '#5b3a39',
  accent: '#f8bbb9', accent2: '#d9d0f0', highlight: '#fbe7a1', sky: '#cfe3f3', fresh: '#d3e6cc',
}
export const FALLBACK_FONTS: Record<FontRole, string> = { heading: 'Fredoka Variable', body: 'Nunito Variable', accent: 'Caveat Variable' }

export function resolveColor(style: BrandStyle | null | undefined, role: ColorRole): string {
  if (style) {
    const byRole = style.roles?.[role] && style.colors.find((c) => c.id === style.roles![role])
    if (byRole) return byRole.hex
    const byName = style.colors.find((c) => c.name.toLowerCase() === DEFAULT_ROLE_NAMES[role].toLowerCase())
    if (byName) return byName.hex
  }
  return FALLBACK_HEX[role]
}

export function resolveFont(style: BrandStyle | null | undefined, role: FontRole): string {
  return style?.fonts[role] || FALLBACK_FONTS[role]
}

const paint = (p: Paint, s: BrandStyle | null | undefined): Paint => (p.role ? { ...p, color: resolveColor(s, p.role) } : p)

function brandBackground(b: Background, s: BrandStyle | null | undefined): Background {
  switch (b.kind) {
    case 'solid': return { ...b, paint: paint(b.paint, s) }
    case 'gradient': return { ...b, from: paint(b.from, s), to: paint(b.to, s) }
    case 'pattern': return { ...b, paint: paint(b.paint, s), dot: paint(b.dot, s) }
    case 'image': return b.tint ? { ...b, tint: paint(b.tint, s) } : b
  }
}

function brandElement(e: DesignElement, s: BrandStyle | null | undefined): DesignElement {
  switch (e.type) {
    case 'text': return {
      ...e,
      paint: paint(e.paint, s),
      font: e.font.role ? { ...e.font, family: resolveFont(s, e.font.role) } : e.font,
      stroke: e.stroke && { ...e.stroke, paint: paint(e.stroke.paint, s) },
      bg: e.bg && { ...e.bg, paint: paint(e.bg.paint, s) },
    }
    case 'shape': return { ...e, fill: e.fill && paint(e.fill, s), stroke: e.stroke && { ...e.stroke, paint: paint(e.stroke.paint, s) } }
    case 'decor': return { ...e, paint: paint(e.paint, s) }
    case 'image': return { ...e, border: e.border && { ...e.border, paint: paint(e.border.paint, s) }, backdrop: e.backdrop && paint(e.backdrop, s) }
  }
}

/**
 * Re-resolves every brand token (colors with a role, fonts with a role) against
 * a style. Values the user changed by hand have no role any more and are kept.
 * Used when a template is instantiated and when the user explicitly clicks
 * "Apply current brand style" — never automatically on saved designs.
 */
export function applyBrand(pages: Page[], style: BrandStyle | null | undefined): Page[] {
  return pages.map((p) => ({ ...p, background: brandBackground(p.background, style), elements: p.elements.map((e) => brandElement(e, style)) }))
}

/** All the color roles a style resolves to, for swatch pickers. */
export function brandSwatches(style: BrandStyle | null | undefined) {
  return (style?.colors ?? []).map((c) => ({ name: c.name, hex: c.hex }))
}
