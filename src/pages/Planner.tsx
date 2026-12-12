import { useLiveQuery } from 'dexie-react-hooks'
import { Bell, BellOff, CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Download, Flag, List, Plus, Rows3 } from 'lucide-react'
import { useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useToast } from '../components/feedback'
import { Button, Chip, EmptyState, PageHeader } from '../components/ui'
import { db } from '../db/db'
import type { ID } from '../db/types'
import { downloadBlob } from '../lib/backup'
import { formatDate } from '../lib/format'
import { addDays, dayKey, monthGrid, movePlan, newCampaign, newPlan, parseDay, plansToIcs, savePlan, todayKey, weekDays } from '../content/store'
import { PLAN_STATUSES, PLAN_TYPES, type Campaign, type ContentPlan, type PlanStatus, type PlanType } from '../content/types'
import { CampaignEditor } from '../content/ui/CampaignEditor'
import { PlanEditor } from '../content/ui/PlanEditor'
import { STATUS_DOT, STATUS_STYLE, TYPE_EMOJI } from '../content/ui/planStyle'
import { WorkThumb } from '../content/ui/shared'
import { useBlobUrl } from '../design/templateThumbs'
import { notificationsSupported, requestNotifications } from '../content/useReminders'

type View = 'month' | 'week' | 'list'
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const typeLabel = (t: PlanType) => PLAN_TYPES.find((x) => x.id === t)!.label
const statusLabel = (s: PlanStatus) => PLAN_STATUSES.find((x) => x.id === s)!.label
const byTime = (a: ContentPlan, b: ContentPlan) => (a.date ?? '').localeCompare(b.date ?? '') || (a.time ?? '99').localeCompare(b.time ?? '99') || a.createdAt - b.createdAt
const DRAG = 'application/x-yumori-plan'

export default function Planner() {
  const [params, setParams] = useSearchParams()
  const toast = useToast()
  const view = (params.get('view') as View) || 'month'
  const anchor = params.get('d') || todayKey()
  const today = todayKey()
  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v == null) next.delete(k); else next.set(k, v) }
    setParams(next, { replace: true })
  }

  const plans = useLiveQuery(() => db.plans.toArray(), [])
  const campaigns = useLiveQuery(() => db.campaigns.orderBy('start').toArray(), []) ?? []
  const work = useLiveQuery(async () => {
    const [designs, videos] = await Promise.all([db.designs.toArray(), db.videoProjects.toArray()])
    return new Map<ID, { name: string; thumb?: Blob; video?: boolean }>([
      ...designs.map((d) => [d.id, { name: d.name, thumb: d.thumb }] as const),
      ...videos.map((v) => [v.id, { name: v.name, thumb: v.thumb, video: true }] as const),
    ])
  }, []) ?? new Map()

  const [statuses, setStatuses] = useState<PlanStatus[]>([])
  const [type, setType] = useState<PlanType | 'all'>('all')
  const [campaignFilter, setCampaignFilter] = useState<ID | 'all'>('all')
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [draft, setDraft] = useState<{ plan: ContentPlan; isNew: boolean } | null>(null)
  const [campaignDraft, setCampaignDraft] = useState<{ campaign: Campaign; isNew: boolean } | null>(null)
  const [notif, setNotif] = useState(() => (notificationsSupported() ? Notification.permission : 'denied'))

  const filtered = useMemo(() => (plans ?? []).filter((p) =>
    (!statuses.length || statuses.includes(p.status)) && (type === 'all' || p.type === type) && (campaignFilter === 'all' || p.campaignId === campaignFilter)),
  [plans, statuses, type, campaignFilter])
  const byDay = useMemo(() => {
    const m = new Map<string, ContentPlan[]>()
    for (const p of filtered) if (p.date) m.set(p.date, [...(m.get(p.date) ?? []), p])
    for (const list of m.values()) list.sort(byTime)
    return m
  }, [filtered])
  const unscheduled = filtered.filter((p) => !p.date).sort((a, b) => b.updatedAt - a.updatedAt)
  const shownCampaigns = campaigns.filter((c) => campaignFilter === 'all' || c.id === campaignFilter)

  // Editors open from the URL too (links from Caption Studio, Home, design editor).
  const editId = params.get('edit')
  const urlPlan = editId ? plans?.find((p) => p.id === editId) : undefined
  const openPlan = (p: ContentPlan) => { setCampaignDraft(null); setDraft({ plan: p, isNew: false }) }
  const newOn = (date: string | null, patch: Partial<ContentPlan> = {}) => { setCampaignDraft(null); setDraft({ plan: newPlan({ date, ...patch }), isNew: true }) }
  const closePlan = () => { setDraft(null); if (editId) setParam({ edit: null }) }

  const drop = async (e: DragEvent, date: string | null) => {
    e.preventDefault()
    const id = e.dataTransfer.getData(DRAG)
    const p = plans?.find((x) => x.id === id)
    if (!p || p.date === date) return
    await movePlan(id, date)
    toast(date ? `Moved to ${formatDate(parseDay(date).getTime(), { weekday: 'short', day: 'numeric', month: 'short' })}` : 'Moved to unscheduled')
  }

  const step = (dir: number) => {
    const d = parseDay(anchor)
    if (view === 'week') setParam({ d: addDays(anchor, dir * 7) })
    else setParam({ d: dayKey(new Date(d.getFullYear(), d.getMonth() + dir, 1)) })
  }
  const anchorDate = parseDay(anchor)
  const periodLabel = view === 'week'
    ? (() => { const w = weekDays(anchor); return `${formatDate(parseDay(w[0]).getTime(), { day: 'numeric', month: 'short' })} – ${formatDate(parseDay(w[6]).getTime(), { day: 'numeric', month: 'short', year: 'numeric' })}` })()
    : anchorDate.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

  const exportIcs = () => {
    const list = filtered.filter((p) => p.date && p.status !== 'published' && p.date >= addDays(today, -1))
    if (!list.length) { toast('No upcoming dated posts to add', 'error'); return }
    downloadBlob(new Blob([plansToIcs(list, typeLabel)], { type: 'text/calendar' }), 'yumori-content-plan.ics')
    toast(`${list.length} post${list.length === 1 ? '' : 's'} ready to add to your calendar app`)
  }

  if (!plans) return null
  const counts = Object.fromEntries(PLAN_STATUSES.map((s) => [s.id, plans.filter((p) => p.status === s.id).length])) as Record<PlanStatus, number>

  return (
    <div>
      <PageHeader eyebrow="Content Planner" title="Your little content calendar" decor="star"
        subtitle="Plan posts, link your designs and captions, and see the month at a glance. Posting itself happens in the Instagram app."
        actions={<>
          <Button variant="outline" icon={<Flag className="size-4" />} onClick={() => setCampaignDraft({ campaign: newCampaign({ start: today, end: addDays(today, 13) }), isNew: true })}>New campaign</Button>
          <Button icon={<Plus className="size-4" />} onClick={() => newOn(selectedDay ?? (view === 'list' ? null : today))}>Plan a post</Button>
        </>} />

      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Calendar view" className="inline-flex rounded-full bg-paper p-1 shadow-soft ring-1 ring-cocoa/10">
          {([['month', 'Month', CalendarDays], ['week', 'Week', Rows3], ['list', 'List', List]] as const).map(([id, label, Icon]) => (
            <button key={id} type="button" role="radio" aria-checked={view === id} onClick={() => setParam({ view: id === 'month' ? null : id })}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-display text-[0.86rem] ${view === id ? 'bg-cocoa text-white' : 'text-cocoa-deep hover:bg-petal'}`}>
              <Icon className="size-4" />{label}
            </button>
          ))}
        </div>
        {view !== 'list' && (
          <div className="flex items-center gap-1">
            <button type="button" aria-label={`Previous ${view}`} onClick={() => step(-1)} className="grid size-9 place-items-center rounded-full hover:bg-petal"><ChevronLeft className="size-5" /></button>
            <h2 className="min-w-40 text-center font-display text-[1.05rem] text-cocoa-deep" aria-live="polite">{periodLabel}</h2>
            <button type="button" aria-label={`Next ${view}`} onClick={() => step(1)} className="grid size-9 place-items-center rounded-full hover:bg-petal"><ChevronRight className="size-5" /></button>
            <Button size="sm" variant="ghost" onClick={() => { setParam({ d: null }); setSelectedDay(today) }}>Today</Button>
          </div>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {notificationsSupported() && notif !== 'granted' && (
            <Button size="sm" variant="ghost" icon={notif === 'denied' ? <BellOff className="size-4" /> : <Bell className="size-4" />} disabled={notif === 'denied'}
              title={notif === 'denied' ? 'Notifications are blocked for this site in your browser settings' : undefined}
              onClick={async () => setNotif(await requestNotifications())}>
              {notif === 'denied' ? 'Notifications blocked' : 'Allow reminder pop-ups'}
            </Button>
          )}
          <Button size="sm" variant="outline" icon={<Download className="size-4" />} onClick={exportIcs}>Add to my calendar (.ics)</Button>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Chip active={!statuses.length} onClick={() => setStatuses([])} count={plans.length}>All</Chip>
        {PLAN_STATUSES.map((s) => (
          <Chip key={s.id} active={statuses.includes(s.id)} count={counts[s.id]}
            onClick={() => setStatuses((cur) => (cur.includes(s.id) ? cur.filter((x) => x !== s.id) : [...cur, s.id]))}>
            <span className={`size-2 rounded-full ${STATUS_DOT[s.id]}`} />{s.label}
          </Chip>
        ))}
        <select className="field w-auto py-1.5 text-[0.85rem]" aria-label="Filter by format" value={type} onChange={(e) => setType(e.target.value as PlanType | 'all')}>
          <option value="all">All formats</option>
          {PLAN_TYPES.map((t) => <option key={t.id} value={t.id}>{TYPE_EMOJI[t.id]} {t.label}</option>)}
        </select>
        {campaigns.length > 0 && (
          <select className="field w-auto py-1.5 text-[0.85rem]" aria-label="Filter by campaign" value={campaignFilter} onChange={(e) => setCampaignFilter(e.target.value)}>
            <option value="all">All campaigns</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_17rem]">
        <div className="min-w-0">
          {view === 'month' && (
            <MonthView anchor={anchor} today={today} byDay={byDay} campaigns={shownCampaigns} selected={selectedDay}
              onSelect={(d) => setSelectedDay(d === selectedDay ? null : d)} onOpen={openPlan} onDrop={drop} onNew={(d) => newOn(d)}
              onCampaign={(c) => setCampaignDraft({ campaign: c, isNew: false })} work={work} />
          )}
          {view === 'week' && <WeekView anchor={anchor} today={today} byDay={byDay} campaigns={shownCampaigns} onOpen={openPlan} onDrop={drop} onNew={(d) => newOn(d)} work={work} />}
          {view === 'list' && <ListView plans={filtered} today={today} onOpen={openPlan} work={work} onNew={() => newOn(null)} />}
        </div>

        <aside className="space-y-5">
          <section className="card p-4" onDragOver={(e) => e.preventDefault()} onDrop={(e) => void drop(e, null)} aria-label="Unscheduled">
            <h3 className="eyebrow mb-1">Ideas &amp; unscheduled</h3>
            <p className="mb-3 text-[0.75rem] text-ink-soft">Drag onto a day to schedule.</p>
            {unscheduled.length === 0
              ? <p className="rounded-2xl bg-cream/70 p-3 text-[0.82rem] text-ink-soft">Nothing waiting. Jot down an idea for later!</p>
              : <div className="space-y-1.5">{unscheduled.map((p) => <PlanPill key={p.id} plan={p} onOpen={openPlan} />)}</div>}
            <Button size="sm" variant="ghost" className="mt-2" icon={<Plus className="size-4" />} onClick={() => newOn(null)}>New idea</Button>
          </section>

          <section className="card p-4" aria-label="Campaigns">
            <div className="mb-3 flex items-center justify-between"><h3 className="eyebrow">Campaigns</h3>
              <button type="button" className="grid size-8 place-items-center rounded-full hover:bg-petal" aria-label="New campaign" onClick={() => setCampaignDraft({ campaign: newCampaign(), isNew: true })}><Plus className="size-4" /></button>
            </div>
            {campaigns.length === 0
              ? <p className="rounded-2xl bg-cream/70 p-3 text-[0.82rem] text-ink-soft">Group posts for a launch, a sale or a season — they show as a coloured band on the calendar.</p>
              : (
                <ul className="space-y-2">
                  {campaigns.map((c) => {
                    const posts = plans.filter((p) => p.campaignId === c.id)
                    const done = posts.filter((p) => p.status === 'published').length
                    return (
                      <li key={c.id}>
                        <button type="button" onClick={() => setCampaignDraft({ campaign: c, isNew: false })} className="w-full rounded-2xl bg-cream/60 p-3 text-left ring-1 ring-cocoa/10 hover:bg-petal/50">
                          <span className="flex items-center gap-2"><span className="size-3 rounded-full" style={{ background: c.color }} /><span className="truncate font-display text-[0.9rem] text-cocoa-deep">{c.name}</span></span>
                          <span className="mt-0.5 block text-[0.72rem] text-ink-soft">{formatDate(parseDay(c.start).getTime(), { day: 'numeric', month: 'short' })} – {formatDate(parseDay(c.end).getTime(), { day: 'numeric', month: 'short' })} · {posts.length} post{posts.length === 1 ? '' : 's'}</span>
                          {posts.length > 0 && (
                            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white" aria-label={`${done} of ${posts.length} published`}>
                              <span className="block h-full rounded-full" style={{ width: `${(done / posts.length) * 100}%`, background: c.color }} />
                            </span>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
          </section>
        </aside>
      </div>

      {(draft || urlPlan) && (
        <PlanEditor plan={draft?.plan ?? urlPlan!} isNew={draft?.isNew} onClose={closePlan} />
      )}
      {campaignDraft && (
        <CampaignEditor campaign={campaignDraft.campaign} isNew={campaignDraft.isNew} onClose={() => setCampaignDraft(null)}
          onOpenPlan={openPlan} onAddPlan={(c) => newOn(c.start >= today ? c.start : (c.end >= today ? today : c.start), { campaignId: c.id })} />
      )}
    </div>
  )
}

/* ───────────── Pieces ───────────── */

function PlanPill({ plan, onOpen, compact }: { plan: ContentPlan; onOpen: (p: ContentPlan) => void; compact?: boolean }) {
  return (
    <button type="button" draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG, plan.id); e.dataTransfer.effectAllowed = 'move' }}
      onClick={(e) => { e.stopPropagation(); onOpen(plan) }}
      aria-label={`${plan.title || 'Untitled post'}, ${typeLabel(plan.type)}, ${statusLabel(plan.status)}${plan.time ? `, ${plan.time}` : ''}`}
      className={`flex w-full cursor-grab items-center gap-1 truncate rounded-lg px-1.5 text-left active:cursor-grabbing ${compact ? 'py-0.5 text-[0.7rem]' : 'py-1.5 text-[0.8rem]'} ${STATUS_STYLE[plan.status]} ring-1 ring-black/5 hover:brightness-[0.97]`}>
      <span aria-hidden className="shrink-0">{TYPE_EMOJI[plan.type]}</span>
      {plan.time && <span className="shrink-0 tabular-nums opacity-75">{plan.time}</span>}
      <span className={`truncate ${plan.status === 'published' ? 'line-through decoration-1 opacity-70' : ''}`}>{plan.title || 'Untitled post'}</span>
    </button>
  )
}

function campaignsOn(day: string, campaigns: Campaign[]) {
  return campaigns.filter((c) => c.start <= day && day <= c.end)
}

function MonthView({ anchor, today, byDay, campaigns, selected, onSelect, onOpen, onDrop, onNew, onCampaign, work }: {
  anchor: string; today: string; byDay: Map<string, ContentPlan[]>; campaigns: Campaign[]; selected: string | null
  onSelect: (d: string) => void; onOpen: (p: ContentPlan) => void; onDrop: (e: DragEvent, d: string) => void; onNew: (d: string) => void
  onCampaign: (c: Campaign) => void; work: Map<ID, { name: string; thumb?: Blob; video?: boolean }>
}) {
  const a = parseDay(anchor)
  const weeks = monthGrid(a.getFullYear(), a.getMonth())
  const month = a.getMonth()
  const [over, setOver] = useState<string | null>(null)
  const dayPlans = selected ? byDay.get(selected) ?? [] : []
  return (
    <div>
      <div className="card overflow-hidden p-0">
        <div className="grid grid-cols-7 border-b border-cocoa/10 bg-cream/60">
          {WEEKDAYS.map((w) => <div key={w} className="py-2 text-center font-display text-[0.75rem] text-cocoa">{w}</div>)}
        </div>
        <div className="grid grid-cols-7" role="grid" aria-label="Month">
          {weeks.flat().map((d, i) => {
            const list = byDay.get(d) ?? []
            const inMonth = parseDay(d).getMonth() === month
            const camps = campaignsOn(d, campaigns)
            const isMon = i % 7 === 0
            return (
              <div key={d} role="gridcell" aria-selected={selected === d}
                onClick={() => onSelect(d)} onDoubleClick={() => onNew(d)}
                onDragOver={(e) => { e.preventDefault(); setOver(d) }} onDragLeave={() => setOver((o) => (o === d ? null : o))}
                onDrop={(e) => { setOver(null); onDrop(e, d) }}
                className={`relative min-h-[4.6rem] cursor-pointer border-b border-r border-cocoa/10 p-1 transition sm:min-h-[7.2rem] sm:p-1.5 ${inMonth ? 'bg-paper' : 'bg-cream/40 text-ink-soft/60'} ${selected === d ? 'ring-2 ring-inset ring-cocoa' : ''} ${over === d ? 'bg-petal' : 'hover:bg-petal/30'}`}>
                <div className="flex items-center justify-between">
                  <span className={`grid size-6 place-items-center rounded-full text-[0.78rem] tabular-nums ${d === today ? 'bg-cocoa font-semibold text-white' : ''}`}>{parseDay(d).getDate()}</span>
                  {list.length > 0 && <span className="text-[0.65rem] text-ink-soft sm:hidden">{list.length}</span>}
                </div>
                {camps.map((c) => (
                  <button key={c.id} type="button" onClick={(e) => { e.stopPropagation(); onCampaign(c) }} title={c.name}
                    className="mt-0.5 block h-1.5 w-full truncate rounded-full text-left text-[0.62rem] leading-none sm:h-auto sm:px-1.5 sm:py-0.5" style={{ background: c.color }}>
                    <span className="hidden text-ink sm:inline">{d === c.start || isMon ? c.name : ' '}</span>
                  </button>
                ))}
                {/* Phones: dots. Larger screens: titles. */}
                <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">{list.slice(0, 4).map((p) => <span key={p.id} className={`size-1.5 rounded-full ${STATUS_DOT[p.status]}`} />)}</div>
                <div className="mt-1 hidden space-y-0.5 sm:block">
                  {list.slice(0, 3).map((p) => <PlanPill key={p.id} plan={p} onOpen={onOpen} compact />)}
                  {list.length > 3 && <span className="block px-1 text-[0.68rem] text-cocoa">+{list.length - 3} more</span>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      {selected && (
        <section className="card mt-4 p-4" aria-label="Selected day">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-[1.05rem] text-cocoa-deep">{formatDate(parseDay(selected).getTime(), { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
            <Button size="sm" icon={<CalendarPlus className="size-4" />} onClick={() => onNew(selected)}>Plan a post on this day</Button>
          </div>
          {dayPlans.length === 0
            ? <p className="text-[0.88rem] text-ink-soft">Nothing planned yet.</p>
            : <div className="space-y-2">{dayPlans.map((p) => <PlanRow key={p.id} plan={p} onOpen={onOpen} work={work} />)}</div>}
        </section>
      )}
    </div>
  )
}

function WeekView({ anchor, today, byDay, campaigns, onOpen, onDrop, onNew, work }: {
  anchor: string; today: string; byDay: Map<string, ContentPlan[]>; campaigns: Campaign[]
  onOpen: (p: ContentPlan) => void; onDrop: (e: DragEvent, d: string) => void; onNew: (d: string) => void; work: Map<ID, { name: string; thumb?: Blob; video?: boolean }>
}) {
  const [over, setOver] = useState<string | null>(null)
  return (
    <div className="grid gap-3 md:grid-cols-7">
      {weekDays(anchor).map((d) => {
        const list = byDay.get(d) ?? []
        return (
          <section key={d} aria-label={formatDate(parseDay(d).getTime(), { weekday: 'long', day: 'numeric', month: 'long' })}
            onDragOver={(e) => { e.preventDefault(); setOver(d) }} onDragLeave={() => setOver((o) => (o === d ? null : o))} onDrop={(e) => { setOver(null); onDrop(e, d) }}
            className={`card flex min-h-32 flex-col p-2.5 md:min-h-[22rem] ${over === d ? 'bg-petal' : ''} ${d === today ? 'ring-2 ring-cocoa/50' : ''}`}>
            <header className="mb-2 flex items-baseline justify-between px-0.5">
              <span className="font-display text-[0.8rem] text-cocoa">{parseDay(d).toLocaleDateString('en-GB', { weekday: 'short' })}</span>
              <span className={`grid size-7 place-items-center rounded-full text-[0.9rem] tabular-nums ${d === today ? 'bg-cocoa text-white' : 'text-cocoa-deep'}`}>{parseDay(d).getDate()}</span>
            </header>
            {campaignsOn(d, campaigns).map((c) => <span key={c.id} className="mb-1 block truncate rounded-full px-2 py-0.5 text-[0.65rem]" style={{ background: c.color }}>{c.name}</span>)}
            <div className="flex-1 space-y-2">
              {list.map((p) => <WeekCard key={p.id} plan={p} onOpen={onOpen} work={work} />)}
            </div>
            <button type="button" onClick={() => onNew(d)} className="mt-2 rounded-xl py-1.5 text-[0.75rem] text-cocoa hover:bg-petal" aria-label={`Plan a post on ${d}`}>+ Add</button>
          </section>
        )
      })}
    </div>
  )
}

function WeekCard({ plan, onOpen, work }: { plan: ContentPlan; onOpen: (p: ContentPlan) => void; work: Map<ID, { name: string; thumb?: Blob; video?: boolean }> }) {
  const w = work.get(plan.designId ?? plan.videoId ?? '')
  const url = useBlobUrl(w?.thumb)
  return (
    <button type="button" draggable onDragStart={(e) => e.dataTransfer.setData(DRAG, plan.id)} onClick={() => onOpen(plan)}
      className="block w-full cursor-grab overflow-hidden rounded-xl bg-cream/80 text-left ring-1 ring-cocoa/10 hover:bg-petal/60">
      {url && <img src={url} alt="" className="aspect-[4/3] w-full bg-petal/40 object-contain" />}
      <span className="block p-2">
        <span className="flex items-center gap-1 text-[0.68rem] text-ink-soft">{TYPE_EMOJI[plan.type]} {plan.time ?? 'Any time'}</span>
        <span className="mt-0.5 line-clamp-2 text-[0.8rem] text-cocoa-deep">{plan.title || 'Untitled post'}</span>
        <span className={`mt-1 inline-block rounded-full px-1.5 text-[0.65rem] ${STATUS_STYLE[plan.status]}`}>{statusLabel(plan.status)}</span>
      </span>
    </button>
  )
}

function PlanRow({ plan, onOpen, work, showDate }: { plan: ContentPlan; onOpen: (p: ContentPlan) => void; work: Map<ID, { name: string; thumb?: Blob; video?: boolean }>; showDate?: boolean }) {
  const w = work.get(plan.designId ?? plan.videoId ?? '')
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-cream/60 p-2 pr-3 ring-1 ring-cocoa/10">
      <button type="button" onClick={() => onOpen(plan)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <WorkThumb blob={w?.thumb} video={w?.video} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-[0.92rem] text-cocoa-deep">{plan.title || 'Untitled post'}</span>
          <span className="block text-[0.75rem] text-ink-soft">
            {TYPE_EMOJI[plan.type]} {typeLabel(plan.type)}
            {showDate && plan.date && ` · ${formatDate(parseDay(plan.date).getTime(), { weekday: 'short', day: 'numeric', month: 'short' })}`}
            {plan.time && ` · ${plan.time}`}{plan.remindBefore != null && ' · 🔔'}{!plan.caption.trim() && ' · no caption yet'}
          </span>
        </span>
      </button>
      <select aria-label={`Status of ${plan.title || 'post'}`} value={plan.status} onChange={(e) => void savePlan({ ...plan, status: e.target.value as PlanStatus })}
        className={`rounded-full border-0 py-1 pl-2.5 pr-7 text-[0.75rem] ring-1 ring-black/5 ${STATUS_STYLE[plan.status]}`}>
        {PLAN_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
    </div>
  )
}

function ListView({ plans, today, onOpen, work, onNew }: { plans: ContentPlan[]; today: string; onOpen: (p: ContentPlan) => void; work: Map<ID, { name: string; thumb?: Blob; video?: boolean }>; onNew: () => void }) {
  if (!plans.length) {
    return <EmptyState title="Nothing planned yet" decor="star" action={<Button icon={<Plus className="size-4" />} onClick={onNew}>Plan a post</Button>}>Add your first post idea, then give it a date when you're ready.</EmptyState>
  }
  const dated = plans.filter((p) => p.date).sort(byTime)
  const groups: [string, ContentPlan[], ReactNode?][] = [
    ['Overdue', dated.filter((p) => p.date! < today && p.status !== 'published'), <span className="text-[0.75rem] text-danger">These dates have passed — post, move or mark them.</span>],
    ['Today', dated.filter((p) => p.date === today)],
    ['Next 7 days', dated.filter((p) => p.date! > today && p.date! <= addDays(today, 7))],
    ['Later', dated.filter((p) => p.date! > addDays(today, 7))],
    ['Ideas without a date', plans.filter((p) => !p.date)],
    ['Published', dated.filter((p) => p.date! < today && p.status === 'published').reverse()],
  ]
  return (
    <div className="space-y-6">
      {groups.filter(([, list]) => list.length).map(([title, list, note]) => (
        <section key={title} aria-label={title}>
          <h3 className="eyebrow mb-1">{title} ({list.length})</h3>
          {note}
          <div className="mt-2 space-y-2">{list.map((p) => <PlanRow key={p.id} plan={p} onOpen={onOpen} work={work} showDate />)}</div>
        </section>
      ))}
    </div>
  )
}
