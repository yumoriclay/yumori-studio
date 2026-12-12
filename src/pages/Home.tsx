import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, Clapperboard, Film, GalleryHorizontal, Heart, Image as ImageIcon, MessageSquareHeart, PackagePlus, Smartphone, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Decor, MediaImage } from '../components/ui'
import { db } from '../db/db'
import { usePreferences } from '../hooks/usePreferences'
import { formatDate, formatPrice, relativeTime } from '../lib/format'
import { parseDay, todayKey } from '../content/store'
import { PLAN_STATUSES, type ContentPlan } from '../content/types'
import { STATUS_STYLE, TYPE_EMOJI } from '../content/ui/planStyle'
import { suggestIdeas } from '../lib/ideas'
import { isLowStock, mainPhoto } from '../lib/products'
import { getTemplatePrefs } from '../design/store'
import { TEMPLATES } from '../design/templates'
import { useBlobUrl, useTemplateThumb } from '../design/templateThumbs'
import type { Design } from '../design/types'
import { activeBrandStyle } from '../design/store'
import type { TemplateDef } from '../design/templates'

function greeting(h: number) {
  if (h < 11) return 'Good morning'
  if (h < 15) return 'Good afternoon'
  if (h < 19) return 'Good evening'
  return 'Good night'
}

const FORMAT_TONE: Record<string, string> = {
  'Feed Post': 'bg-petal text-cocoa-deep',
  Story: 'bg-lavender-light text-[#5d4f86]',
  Carousel: 'bg-butter-light text-[#7a6224]',
  Reel: 'bg-sky-light text-[#3f6585]',
}

export default function Home() {
  const prefs = usePreferences()
  const data = useLiveQuery(async () => {
    const products = await db.products.toArray()
    return {
      products,
      assets: await db.assets.count(),
      favorites: await db.assets.filter((a) => a.favorite).limit(8).toArray(),
      designs: await db.designs.orderBy('updatedAt').reverse().toArray(),
      videos: await db.videoProjects.count(),
      plans: await db.plans.toArray(),
      templatePrefs: await getTemplatePrefs(),
      lastBackupAt: ((await db.settings.get('lastBackupAt'))?.value as number | undefined) ?? null,
      lastChange: Math.max(0, ...products.map((p) => p.updatedAt ?? p.createdAt), (await db.designs.orderBy('updatedAt').last())?.updatedAt ?? 0),
    }
  }, [])

  const products = data?.products ?? []
  const active = products.filter((p) => !p.archived)
  const low = active.filter((p) => isLowStock(p, prefs.lowStockThreshold))
  const recent = [...active].sort((a, b) => b.createdAt - a.createdAt).slice(0, 6)
  const ideas = suggestIdeas(products, prefs.lowStockThreshold)
  const hour = new Date().getHours()
  const designs = (data?.designs ?? []).filter((d) => d.status !== 'archived')
  const recentDesigns = designs.slice(0, 6)
  const drafts = designs.filter((d) => d.status === 'draft').slice(0, 6)
  const uses = data?.templatePrefs.uses ?? {}
  const favT = data?.templatePrefs.favorites ?? []
  // Most used first, then favorites; until something is used, a few starters.
  const topTemplates = [...new Set([...Object.entries(uses).sort((a, b) => b[1] - a[1]).map(([id]) => id), ...favT])]
    .map((id) => TEMPLATES.find((t) => t.id === id)).filter(Boolean).slice(0, 4) as TemplateDef[]

  return (
    <div className="space-y-7">
      {data && data.lastChange > 0 && (data.lastBackupAt == null || (Date.now() - data.lastBackupAt > 7 * 864e5 && data.lastChange > data.lastBackupAt)) && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl bg-butter-light px-4 py-3 text-[0.88rem] text-[#7a6224]">
          <span className="flex-1">{data.lastBackupAt == null ? 'Your work is only saved in this browser and has never been backed up.' : `Last backup was ${Math.floor((Date.now() - data.lastBackupAt) / 864e5)} days ago and you have made changes since.`}</span>
          <Link to="/settings" className="font-display text-cocoa-deep underline-offset-2 hover:underline">Download a backup</Link>
        </div>
      )}
      {/* Welcome */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-petal via-paper to-lavender-light px-6 py-7 shadow-soft ring-1 ring-cocoa/10 sm:px-9 sm:py-9">
        <Decor id="sparkle" className="absolute left-[46%] top-5 hidden size-5 sm:block" />
        <Decor id="star" className="absolute bottom-6 left-[38%] hidden size-6 md:block" />
        <Decor id="cloud" className="absolute -right-4 top-4 hidden w-24 opacity-90 md:block" />
        <div className="relative flex items-center justify-between gap-3 sm:gap-6">
          <div>
            <p className="eyebrow">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <h1 className="mt-1 text-[1.9rem] font-semibold leading-tight sm:text-[2.4rem]">
              {greeting(hour)}{prefs.ownerName ? `, ${prefs.ownerName}` : ''}!
            </h1>
            <p className="font-hand text-[1.5rem] text-cocoa sm:text-[1.7rem]">What shall we make today?</p>
            {!prefs.ownerName && <Link to="/settings" className="mt-1 inline-block text-[0.8rem] text-cocoa underline-offset-2 hover:underline">Add your name in Settings</Link>}
          </div>
          <img src="/brand/mascot.webp" alt="Yumori mascot" className="h-16 w-auto shrink-0 drop-shadow-md sm:h-28 lg:h-36" />
        </div>
      </section>

      {/* Quick actions */}
      <section aria-labelledby="qa">
        <h2 id="qa" className="sr-only">Quick actions</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <QuickAction to="/studio?format=feed-portrait" icon={<ImageIcon className="size-6" />} label="Create Feed Post" tone="bg-petal" />
          <QuickAction to="/studio?format=feed-portrait&kind=carousel" icon={<GalleryHorizontal className="size-6" />} label="Create Carousel" tone="bg-mint" />
          <QuickAction to="/studio?format=story" icon={<Smartphone className="size-6" />} label="Create Story" tone="bg-lavender-light" />
          <QuickAction to="/studio?format=reel-cover" icon={<Clapperboard className="size-6" />} label="Create Reel Cover" tone="bg-sky-light" />
          <QuickAction to="/studio?tab=videos&new=video" icon={<Film className="size-6" />} label="Edit Video" tone="bg-peach-light" />
          <QuickAction to="/products?new=1" icon={<PackagePlus className="size-6" />} label="Add Product" tone="bg-butter-light" />
          <QuickAction to="/captions" icon={<MessageSquareHeart className="size-6" />} label="Write Caption" tone="bg-lavender" />
        </div>
      </section>

      {/* Stats — all from stored data */}
      <section aria-label="Studio at a glance" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Designs created" value={data ? data.designs.length : null} decor="sparkle" />
        <Stat label="Videos" value={data?.videos ?? null} decor="star" />
        <Stat label="Designs ready" value={data ? data.designs.filter((d) => d.status === 'ready').length : null} decor="star" />
        <Stat label="Scheduled posts" value={data ? data.plans.filter((p) => p.status === 'scheduled').length : null} decor="cloud" />
        <Stat label="Published posts" value={data ? data.plans.filter((p) => p.status === 'published').length : null} decor="flower" hint="from your planner" />
        <Stat label="Active products" value={data ? active.length : null} decor="mushroom" />
        <Stat label="Low stock" value={data ? low.length : null} decor="heart" hint={`≤ ${prefs.lowStockThreshold} left`} warn={low.length > 0} />
        <Stat label="Brand assets" value={data?.assets ?? null} decor="ribbon" />
      </section>

      {/* Upcoming schedule */}
      {data && <Upcoming plans={data.plans} />}

      {/* Recent designs & drafts */}
      {data && (designs.length > 0 ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <DesignStrip title="Recent designs" designs={recentDesigns} link="/studio?tab=designs" />
          <DesignStrip title="Saved drafts" designs={drafts} link="/studio?tab=designs" empty="No drafts — everything is ready or published." />
        </div>
      ) : (
        <section className="card flex flex-col items-center gap-3 p-6 text-center sm:flex-row sm:text-left">
          <Decor id="sparkle" className="size-12 shrink-0" />
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Your first design is a click away</h2>
            <p className="text-[0.88rem] text-ink-soft">Pick a YUMORI template, drop in a product photo, and export it for Instagram.</p>
          </div>
          <Link to="/studio" className="inline-flex h-11 items-center gap-2 rounded-full bg-cocoa px-5 font-display text-white shadow-stamp hover:bg-cocoa-deep"><Sparkles className="size-4" />Open Design Studio</Link>
        </section>
      ))}

      {/* Template shortcuts */}
      {topTemplates.length > 0 && (
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Your go-to templates</h2>
            <Link to="/studio" className="flex items-center gap-1 font-display text-[0.85rem] text-cocoa hover:underline">All templates <ArrowRight className="size-4" /></Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">{topTemplates.map((t) => <TemplateShortcut key={t.id} t={t} />)}</ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Recently added products */}
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recently added products</h2>
            {recent.length > 0 && <Link to="/products" className="flex items-center gap-1 font-display text-[0.85rem] text-cocoa hover:underline">All products <ArrowRight className="size-4" /></Link>}
          </div>
          {!data ? <div className="skeleton h-40 rounded-2xl" /> : recent.length === 0 ? (
            <div className="grid-paper rounded-2xl px-4 py-8 text-center text-ink-soft">
              <Decor id="mushroom" className="mx-auto mb-2 size-10" />
              No products yet. <Link to="/products?new=1" className="text-cocoa underline">Add your first one</Link> or <Link to="/settings#import" className="text-cocoa underline">import from the website</Link>.
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {recent.map((p) => (
                <li key={p.id}>
                  <Link to={`/products?edit=${p.id}`} className="group block">
                    <MediaImage id={mainPhoto(p)} alt={p.name} className="aspect-square w-full rounded-2xl ring-1 ring-cocoa/10 transition group-hover:shadow-soft" />
                    <p className="mt-1.5 truncate font-display text-[0.88rem] text-cocoa-deep">{p.name}</p>
                    <p className="text-[0.75rem] text-ink-soft">{formatPrice(p.price, prefs.currency)} · {relativeTime(p.createdAt)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Content ideas */}
        <section className="card relative p-5">
          <span className="washi -top-2 right-8 rotate-3 bg-butter" />
          <h2 className="mb-1 text-lg font-semibold">Content ideas for you</h2>
          <p className="mb-4 text-[0.82rem] text-ink-soft">Based on your products today.</p>
          <ul className="space-y-2.5">
            {ideas.map((i) => {
              const body = (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display text-[0.93rem] leading-snug text-cocoa-deep">{i.title}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.68rem] font-semibold ${FORMAT_TONE[i.format]}`}>{i.format}</span>
                  </div>
                  <p className="mt-0.5 text-[0.8rem] text-ink-soft">{i.why}</p>
                </>
              )
              return (
                <li key={i.id}>
                  {i.productId
                    ? <Link to={`/products?edit=${i.productId}`} className="block rounded-2xl bg-cream px-3.5 py-2.5 ring-1 ring-cocoa/10 transition hover:bg-petal/50">{body}</Link>
                    : <div className="rounded-2xl bg-cream px-3.5 py-2.5 ring-1 ring-cocoa/10">{body}</div>}
                </li>
              )
            })}
          </ul>
        </section>
      </div>

      {/* Favorite assets */}
      {data && data.favorites.length > 0 && (
        <section className="card p-5">
          <div className="mb-3 flex items-center gap-2">
            <Heart className="size-4 text-rose" fill="currentColor" />
            <h2 className="text-lg font-semibold">Favorite brand assets</h2>
          </div>
          <ul className="flex gap-3 overflow-x-auto pb-1">
            {data.favorites.map((a) => (
              <li key={a.id} className="checker size-20 shrink-0 overflow-hidden rounded-2xl p-1.5 ring-1 ring-cocoa/10" title={a.name}>
                <MediaImage id={a.mediaId} fit="contain" alt={a.name} className="size-full" />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Upcoming({ plans }: { plans: ContentPlan[] }) {
  const today = todayKey()
  const next = plans.filter((p) => p.date && p.date >= today && p.status !== 'published')
    .sort((a, b) => a.date!.localeCompare(b.date!) || (a.time ?? '99').localeCompare(b.time ?? '99')).slice(0, 5)
  const overdue = plans.filter((p) => p.date && p.date < today && p.status !== 'published').length
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Upcoming content</h2>
        <Link to="/planner?view=list" className="flex items-center gap-1 font-display text-[0.85rem] text-cocoa hover:underline">Open planner <ArrowRight className="size-4" /></Link>
      </div>
      {overdue > 0 && <p className="mb-2 text-[0.82rem] text-danger">{overdue} planned post{overdue === 1 ? ' is' : 's are'} past {overdue === 1 ? 'its' : 'their'} date — <Link className="underline" to="/planner?view=list">check the list</Link>.</p>}
      {next.length === 0
        ? <p className="grid-paper rounded-2xl px-4 py-6 text-center text-ink-soft">Nothing scheduled yet. <Link to="/planner" className="text-cocoa underline">Plan your next post</Link>.</p>
        : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {next.map((p) => (
              <li key={p.id}>
                <Link to={`/planner?edit=${p.id}`} className="block h-full rounded-2xl bg-cream px-3.5 py-2.5 ring-1 ring-cocoa/10 transition hover:bg-petal/50">
                  <span className="block text-[0.72rem] text-cocoa">{p.date === today ? 'Today' : formatDate(parseDay(p.date!).getTime(), { weekday: 'short', day: 'numeric', month: 'short' })}{p.time ? ` · ${p.time}` : ''}</span>
                  <span className="mt-0.5 line-clamp-2 font-display text-[0.9rem] text-cocoa-deep">{TYPE_EMOJI[p.type]} {p.title || 'Untitled post'}</span>
                  <span className={`mt-1 inline-block rounded-full px-2 text-[0.68rem] ${STATUS_STYLE[p.status]}`}>{PLAN_STATUSES.find((x) => x.id === p.status)?.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </section>
  )
}

function DesignStrip({ title, designs, link, empty }: { title: string; designs: Design[]; link: string; empty?: string }) {
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Link to={link} className="flex items-center gap-1 font-display text-[0.85rem] text-cocoa hover:underline">See all <ArrowRight className="size-4" /></Link>
      </div>
      {designs.length === 0 ? <p className="py-4 text-center text-[0.85rem] text-ink-soft">{empty}</p> : (
        <ul className="grid grid-cols-3 gap-3">{designs.map((d) => <DesignThumb key={d.id} d={d} />)}</ul>
      )}
    </section>
  )
}

function DesignThumb({ d }: { d: Design }) {
  const url = useBlobUrl(d.thumb)
  return (
    <li>
      <Link to={`/studio/d/${d.id}`} className="group block">
        <div className="grid aspect-[4/5] place-items-center overflow-hidden rounded-2xl bg-cream ring-1 ring-cocoa/10 transition group-hover:shadow-soft">
          {url ? <img src={url} alt="" className="size-full object-contain" /> : <Sparkles className="size-6 text-blush" />}
        </div>
        <p className="mt-1.5 truncate font-display text-[0.82rem] text-cocoa-deep">{d.name}</p>
        <p className="text-[0.72rem] text-ink-soft">{relativeTime(d.updatedAt)}</p>
      </Link>
    </li>
  )
}

function TemplateShortcut({ t }: { t: TemplateDef }) {
  const style = useLiveQuery(async () => (await activeBrandStyle()) ?? null, [])
  const url = useTemplateThumb(style === undefined ? null : t, 'feed-portrait', style ?? undefined, 300)
  return (
    <li>
      <Link to={`/studio?template=${t.id}`} className="group block">
        {url ? <img src={url} alt="" className="aspect-[4/5] w-full rounded-2xl object-cover ring-1 ring-cocoa/10 transition group-hover:shadow-soft" /> : <div className="skeleton aspect-[4/5] rounded-2xl" />}
        <p className="mt-1.5 truncate font-display text-[0.82rem] text-cocoa-deep">{t.name}</p>
      </Link>
    </li>
  )
}

function QuickAction({ to, icon, label, tone }: { to: string; icon: ReactNode; label: string; tone: string }) {
  return (
    <Link to={to} className={`group flex items-center gap-3 rounded-3xl ${tone} px-4 py-4 ring-1 ring-cocoa/10 transition hover:-translate-y-0.5 hover:shadow-soft`}>
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-paper text-cocoa shadow-soft transition group-hover:rotate-[-6deg]">{icon}</span>
      <span className="font-display text-[0.92rem] font-medium leading-tight text-cocoa-deep">{label}</span>
    </Link>
  )
}

function Stat({ label, value, decor, hint, warn }: { label: string; value: number | null; decor: 'mushroom' | 'heart' | 'cloud' | 'ribbon' | 'sparkle' | 'star' | 'flower'; hint?: string; warn?: boolean }) {
  return (
    <div className="card relative overflow-hidden px-4 py-4">
      <Decor id={decor} className="absolute -right-2 -top-2 w-12 opacity-60" />
      <p className="text-[0.8rem] text-ink-soft">{label}</p>
      {value === null ? <div className="skeleton mt-1 h-8 w-12 rounded-lg" /> : (
        <p className={`font-display text-[2rem] font-semibold leading-none ${warn ? 'text-danger' : 'text-cocoa-deep'}`}>{value}</p>
      )}
      {hint && <p className="mt-1 text-[0.72rem] text-ink-soft">{hint}</p>}
    </div>
  )
}
