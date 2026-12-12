import type { ID } from '../db/types'

/* ───────────── Captions ───────────── */

export const CAPTION_CATEGORIES = [
  { id: 'daily', label: 'Daily Product' },
  { id: 'new-arrival', label: 'New Arrival' },
  { id: 'restock', label: 'Restock Announcement' },
  { id: 'best-seller', label: 'Best Seller' },
  { id: 'custom-order', label: 'Custom Order' },
  { id: 'bts', label: 'Behind the Scenes' },
  { id: 'promo', label: 'Promotion' },
  { id: 'thanks', label: 'Customer Appreciation' },
  { id: 'story', label: 'Storytelling' },
  { id: 'intro', label: 'Product Introduction' },
] as const
export type CaptionCategory = (typeof CAPTION_CATEGORIES)[number]['id']

export const CAPTION_LANGS = [
  { id: 'id', label: 'Bahasa Indonesia' },
  { id: 'en', label: 'English' },
  { id: 'both', label: 'Bilingual' },
] as const
export type CaptionLang = (typeof CAPTION_LANGS)[number]['id']

export const CAPTION_TONES = [
  { id: 'friendly', label: 'Friendly' },
  { id: 'cute', label: 'Cute' },
  { id: 'dreamy', label: 'Dreamy storytelling' },
  { id: 'promo', label: 'Promotional' },
  { id: 'minimal', label: 'Minimalist' },
] as const
export type CaptionTone = (typeof CAPTION_TONES)[number]['id']

export interface Caption {
  id: ID
  title: string
  category: CaptionCategory
  lang: CaptionLang
  tone: CaptionTone
  text: string
  /** Hashtags as typed, e.g. "#yumoriclay #clayart". */
  hashtags: string
  favorite: boolean
  productId: ID | null
  createdAt: number
  updatedAt: number
}

export interface HashtagGroup {
  id: ID
  name: string
  tags: string[]
  createdAt: number
}

/* ───────────── Planner ───────────── */

export const PLAN_TYPES = [
  { id: 'feed', label: 'Feed Post' },
  { id: 'story', label: 'Story' },
  { id: 'carousel', label: 'Carousel' },
  { id: 'reel', label: 'Reel' },
] as const
export type PlanType = (typeof PLAN_TYPES)[number]['id']

export const PLAN_STATUSES = [
  { id: 'idea', label: 'Idea' },
  { id: 'draft', label: 'Draft' },
  { id: 'ready', label: 'Ready' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'published', label: 'Published' },
] as const
export type PlanStatus = (typeof PLAN_STATUSES)[number]['id']

export interface ContentPlan {
  id: ID
  title: string
  type: PlanType
  status: PlanStatus
  /** Local calendar day "YYYY-MM-DD"; null = not on the calendar yet. */
  date: string | null
  /** Local time "HH:MM"; null = any time that day. */
  time: string | null
  productId: ID | null
  designId: ID | null
  videoId: ID | null
  campaignId: ID | null
  caption: string
  hashtags: string
  notes: string
  /** Minutes before the planned time to remind; null = no reminder. */
  remindBefore: number | null
  /** When the reminder for the current date/time was shown. */
  remindedFor: string | null
  createdAt: number
  updatedAt: number
}

export const CAMPAIGN_COLORS = ['#f4b6c2', '#c9b8ec', '#b9d7ef', '#f7dc8f', '#bfe3c0', '#f5c6a5'] as const

export interface Campaign {
  id: ID
  name: string
  /** "YYYY-MM-DD", inclusive. */
  start: string
  end: string
  color: string
  goal: string
  notes: string
  createdAt: number
  updatedAt: number
}
