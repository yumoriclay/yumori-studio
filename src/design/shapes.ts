import type { MaskShape, ShapeKind } from './types'

/**
 * Path builders in local coordinates (0,0)-(w,h). Shared by photo masks,
 * shapes and hit-testing so everything outlines identically.
 */
export function shapePath(kind: MaskShape | ShapeKind, w: number, h: number, radius = 0): Path2D {
  const p = new Path2D()
  switch (kind) {
    case 'rect': {
      const r = Math.max(0, Math.min(radius, w / 2, h / 2))
      if (r > 0) p.roundRect(0, 0, w, h, r)
      else p.rect(0, 0, w, h)
      break
    }
    case 'circle':
    case 'ellipse':
      p.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
      break
    case 'arch': {
      const r = w / 2
      const top = Math.min(r, h)
      p.moveTo(0, h)
      p.lineTo(0, top)
      p.ellipse(w / 2, top, r, top, 0, Math.PI, 0)
      p.lineTo(w, h)
      p.closePath()
      break
    }
    case 'scallop': {
      const n = 16
      const cx = w / 2, cy = h / 2, rx = w / 2, ry = h / 2
      const inner = 0.9
      for (let i = 0; i <= n; i++) {
        const a0 = (i / n) * Math.PI * 2
        const a1 = ((i + 0.5) / n) * Math.PI * 2
        const x0 = cx + Math.cos(a0) * rx * inner, y0 = cy + Math.sin(a0) * ry * inner
        const cpx = cx + Math.cos(a1) * rx * 1.04, cpy = cy + Math.sin(a1) * ry * 1.04
        const a2 = ((i + 1) / n) * Math.PI * 2
        const x2 = cx + Math.cos(a2) * rx * inner, y2 = cy + Math.sin(a2) * ry * inner
        if (i === 0) p.moveTo(x0, y0)
        if (i < n) p.quadraticCurveTo(cpx, cpy, x2, y2)
      }
      p.closePath()
      break
    }
    case 'heart': {
      p.moveTo(w / 2, h * 0.92)
      p.bezierCurveTo(w * 0.1, h * 0.65, -w * 0.02, h * 0.32, w * 0.18, h * 0.12)
      p.bezierCurveTo(w * 0.32, -0.02 * h, w * 0.47, h * 0.08, w / 2, h * 0.24)
      p.bezierCurveTo(w * 0.53, h * 0.08, w * 0.68, -0.02 * h, w * 0.82, h * 0.12)
      p.bezierCurveTo(w * 1.02, h * 0.32, w * 0.9, h * 0.65, w / 2, h * 0.92)
      p.closePath()
      break
    }
    case 'cloud': {
      p.moveTo(w * 0.2, h * 0.92)
      p.bezierCurveTo(-w * 0.02, h * 0.92, -w * 0.02, h * 0.52, w * 0.16, h * 0.5)
      p.bezierCurveTo(w * 0.12, h * 0.18, w * 0.42, h * 0.06, w * 0.5, h * 0.28)
      p.bezierCurveTo(w * 0.58, h * 0.0, w * 0.9, h * 0.06, w * 0.86, h * 0.4)
      p.bezierCurveTo(w * 1.04, h * 0.46, w * 1.02, h * 0.92, w * 0.8, h * 0.92)
      p.closePath()
      break
    }
    case 'blob': {
      p.moveTo(w * 0.5, 0)
      p.bezierCurveTo(w * 0.82, -h * 0.02, w * 1.02, h * 0.24, w * 0.98, h * 0.52)
      p.bezierCurveTo(w * 0.95, h * 0.82, w * 0.72, h * 1.02, w * 0.46, h * 0.99)
      p.bezierCurveTo(w * 0.18, h * 0.96, -w * 0.02, h * 0.76, w * 0.02, h * 0.46)
      p.bezierCurveTo(w * 0.05, h * 0.18, w * 0.24, h * 0.01, w * 0.5, 0)
      p.closePath()
      break
    }
    case 'ticket': {
      const n = Math.min(w, h) * 0.08
      const r = Math.min(radius, n)
      p.moveTo(r, 0)
      p.lineTo(w - r, 0)
      p.arcTo(w, 0, w, r, r)
      p.lineTo(w, h / 2 - n)
      p.arc(w, h / 2, n, -Math.PI / 2, Math.PI / 2, true)
      p.lineTo(w, h - r)
      p.arcTo(w, h, w - r, h, r)
      p.lineTo(r, h)
      p.arcTo(0, h, 0, h - r, r)
      p.lineTo(0, h / 2 + n)
      p.arc(0, h / 2, n, Math.PI / 2, -Math.PI / 2, true)
      p.lineTo(0, r)
      p.arcTo(0, 0, r, 0, r)
      p.closePath()
      break
    }
    case 'star': {
      const cx = w / 2, cy = h / 2
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const r = i % 2 ? 0.45 : 1
        const x = cx + Math.cos(a) * (w / 2) * r, y = cy + Math.sin(a) * (h / 2) * r + h * 0.04
        if (i === 0) p.moveTo(x, y)
        else p.lineTo(x, y)
      }
      p.closePath()
      break
    }
    case 'sparkle': {
      const cx = w / 2, cy = h / 2
      p.moveTo(cx, 0)
      p.quadraticCurveTo(cx + w * 0.07, cy - h * 0.07, w, cy)
      p.quadraticCurveTo(cx + w * 0.07, cy + h * 0.07, cx, h)
      p.quadraticCurveTo(cx - w * 0.07, cy + h * 0.07, 0, cy)
      p.quadraticCurveTo(cx - w * 0.07, cy - h * 0.07, cx, 0)
      p.closePath()
      break
    }
    case 'line':
      p.moveTo(0, h / 2)
      p.lineTo(w, h / 2)
      break
  }
  return p
}
