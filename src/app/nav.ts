import {
  BarChart3, CalendarHeart, Home, MessageSquareHeart, Package, Palette, Settings, Sparkles, type LucideIcon,
} from 'lucide-react'

/**
 * The eight sections of YUMORI STUDIO, in menu order.
 * A section is shown in the menu only when `ready` is true, so the app never
 * shows a placeholder page. Each phase flips its sections on.
 */
export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
  ready: boolean
  /** Shown in the mobile bottom bar (others go under "More"). */
  primaryMobile?: boolean
}

export const NAV: NavItem[] = [
  { path: '/', label: 'Home', icon: Home, ready: true, primaryMobile: true },
  { path: '/studio', label: 'Design Studio', icon: Sparkles, ready: false, primaryMobile: true },
  { path: '/planner', label: 'Content Planner', icon: CalendarHeart, ready: false, primaryMobile: true },
  { path: '/products', label: 'Product Library', icon: Package, ready: true, primaryMobile: true },
  { path: '/captions', label: 'Caption Studio', icon: MessageSquareHeart, ready: false },
  { path: '/assets', label: 'Brand Assets', icon: Palette, ready: true },
  { path: '/analytics', label: 'Analytics', icon: BarChart3, ready: false },
  { path: '/settings', label: 'Settings', icon: Settings, ready: true },
]

export const READY_NAV = NAV.filter((n) => n.ready)
