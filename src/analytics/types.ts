import type { ID } from '../db/types'
import type { PlanType } from '../content/types'

/**
 * Where numbers came from. Manual entries and imported files are stored side by side
 * but never merged or overwritten by each other.
 * 'instagram' is reserved for a future official API connection (see integrations/instagram).
 */
export type MetricSource = 'manual' | 'import' | 'instagram'

export const POST_METRICS = [
  { id: 'reach', label: 'Reach', hint: 'Accounts that saw it' },
  { id: 'impressions', label: 'Impressions / views', hint: 'Times it was shown (Instagram now calls this "Views")' },
  { id: 'likes', label: 'Likes' },
  { id: 'comments', label: 'Comments' },
  { id: 'saves', label: 'Saves' },
  { id: 'shares', label: 'Shares' },
  { id: 'videoViews', label: 'Reel plays', hint: 'For Reels' },
  { id: 'profileVisits', label: 'Profile visits', hint: 'From this post' },
  { id: 'follows', label: 'Follows', hint: 'New followers from this post' },
] as const
export type PostMetric = (typeof POST_METRICS)[number]['id']

export interface PostResult {
  id: ID
  source: MetricSource
  title: string
  type: PlanType
  /** Local day "YYYY-MM-DD" the post went live. */
  postedOn: string
  planId: ID | null
  /** Numbers as recorded; null = not recorded (never treated as 0). */
  metrics: Partial<Record<PostMetric, number | null>>
  permalink: string
  /** Post id from an imported file, used to skip duplicates. */
  externalId: string | null
  /** Groups rows of one imported file so the import can be removed again. */
  importBatch: string | null
  notes: string
  createdAt: number
  updatedAt: number
}

export interface FollowerSnapshot {
  id: ID
  /** "YYYY-MM-DD" */
  date: string
  followers: number
  source: MetricSource
  notes: string
  createdAt: number
}

export interface ImportBatch {
  id: ID
  fileName: string
  rows: number
  importedAt: number
}
