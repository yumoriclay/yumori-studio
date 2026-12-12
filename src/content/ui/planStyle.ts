import type { PlanStatus, PlanType } from '../types'

export const STATUS_STYLE: Record<PlanStatus, string> = {
  idea: 'bg-cream text-ink-soft',
  draft: 'bg-petal text-cocoa-deep',
  ready: 'bg-mint text-[#41633a]',
  scheduled: 'bg-sky text-[#3c5f7d]',
  published: 'bg-lavender-light text-[#6f5fa6]',
}
export const STATUS_DOT: Record<PlanStatus, string> = {
  idea: 'bg-[#d9c3b5]', draft: 'bg-rose', ready: 'bg-[#8fbf84]', scheduled: 'bg-[#7fb0d8]', published: 'bg-[#a597d6]',
}
export const TYPE_EMOJI: Record<PlanType, string> = { feed: '🖼️', story: '📱', carousel: '🎠', reel: '🎬' }
