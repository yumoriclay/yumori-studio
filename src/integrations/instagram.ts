/**
 * Instagram integration layer — prepared, not connected.
 *
 * Official route: the Instagram API with Instagram Login (graph.instagram.com).
 * It needs an Instagram professional (business or creator) account, a Meta developer
 * app, and the permissions `instagram_business_basic` + `instagram_business_manage_insights`
 * (plus `instagram_business_content_publish` for publishing).
 *
 * The access token must never live in this browser app. A connector is expected to
 * be a small server the owner controls that keeps the app secret and token, and that
 * this app calls. Until one is configured, `getInstagramConnector()` returns null and
 * every screen works from manually entered or imported numbers.
 *
 * Data from a connector is saved with `source: 'instagram'`, so it stays separate from
 * numbers typed in by hand (`'manual'`) and CSV imports (`'import'`).
 */
import type { PlanType } from '../content/types'
import type { PostMetric } from '../analytics/types'

export interface InstagramAccount {
  id: string
  username: string
  followers: number
  mediaCount: number
}

export interface InstagramMedia {
  id: string
  caption: string
  type: PlanType
  postedOn: string // YYYY-MM-DD
  permalink: string
  metrics: Partial<Record<PostMetric, number | null>>
}

export interface InstagramConnector {
  /** Server endpoint the connector talks to (never Meta directly from the browser). */
  readonly endpoint: string
  fetchAccount(): Promise<InstagramAccount>
  fetchMedia(since: string): Promise<InstagramMedia[]>
}

/** No connector is configured in this version. */
export function getInstagramConnector(): InstagramConnector | null {
  return null
}

export const INSTAGRAM_REQUIREMENTS = [
  'An Instagram professional account (Business or Creator). A personal account cannot use the API.',
  'A Meta developer app using “Instagram API with Instagram Login” — free to create at developers.facebook.com.',
  'Permissions: instagram_business_basic and instagram_business_manage_insights for numbers; instagram_business_content_publish only if publishing is ever added.',
  'A small private server to keep the app secret and access token out of this browser app. Access tokens expire after about 60 days and must be refreshed by that server.',
  'Insights only cover your own account and are available for a limited time window; some metrics (for example per-post impressions) have been retired or renamed by Meta over time.',
] as const

export const INSTAGRAM_SOURCES = [
  { label: 'Instagram API with Instagram Login', url: 'https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login' },
  { label: 'Insights', url: 'https://developers.facebook.com/docs/instagram-platform/insights' },
  { label: 'User insights reference', url: 'https://developers.facebook.com/docs/instagram-platform/api-reference/instagram-user/insights' },
] as const
