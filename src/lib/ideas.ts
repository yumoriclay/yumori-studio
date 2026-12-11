import type { Product } from '../db/types'
import { isLowStock } from './products'

export interface ContentIdea {
  id: string
  title: string
  why: string
  format: 'Feed Post' | 'Story' | 'Carousel' | 'Reel'
  productId?: string
}

/** Evergreen ideas for a handmade clay shop; one rotates in per day. */
const EVERGREEN: Omit<ContentIdea, 'id'>[] = [
  { title: 'Behind the scenes: from clay ball to charm', why: 'Process videos are some of the most saved posts for handmade shops.', format: 'Reel' },
  { title: 'Studio desk tour', why: 'Show the tiny tools, paints and the corner where Yumori is made.', format: 'Carousel' },
  { title: 'Customer love: share a sweet review', why: 'Real words from buyers build trust for new followers.', format: 'Story' },
  { title: 'How to order a custom piece', why: 'A step-by-step carousel answers DMs before they arrive.', format: 'Carousel' },
  { title: 'Packing an order with love', why: 'Packaging moments feel personal and are easy to film.', format: 'Reel' },
  { title: 'Meet the Yumori Family', why: 'Introduce one character with its little personality.', format: 'Carousel' },
  { title: 'This or that? Poll your followers', why: 'Polls in Stories boost interaction and tell you what to make next.', format: 'Story' },
  { title: 'Tiny details close-up', why: 'Macro shots show the handmade quality that photos at a distance miss.', format: 'Feed Post' },
]

const DAY = 86_400_000

export function suggestIdeas(products: Product[], lowStockThreshold: number, now = Date.now(), max = 6): ContentIdea[] {
  const active = products.filter((p) => !p.archived)
  const ideas: ContentIdea[] = []

  for (const p of active.filter((p) => now - p.createdAt < 14 * DAY).slice(0, 2)) {
    ideas.push({ id: `new-${p.id}`, productId: p.id, format: 'Feed Post', title: `New arrival: ${p.name}`, why: 'Added in the last two weeks — announce it while it\'s fresh.' })
  }
  for (const p of active.filter((p) => isLowStock(p, lowStockThreshold) && p.stock! > 0).slice(0, 2)) {
    ideas.push({ id: `low-${p.id}`, productId: p.id, format: 'Story', title: `Last few left: ${p.name}`, why: `Only ${p.stock} in stock — a gentle "almost gone" story creates urgency.` })
  }
  for (const p of active.filter((p) => p.status === 'sold_out' || p.stock === 0).slice(0, 1)) {
    ideas.push({ id: `sold-${p.id}`, productId: p.id, format: 'Story', title: `Restock waitlist: ${p.name}`, why: 'Sold out — ask followers to react if they want a restock.' })
  }
  for (const p of active.filter((p) => p.photos.length >= 3).slice(0, 1)) {
    ideas.push({ id: `car-${p.id}`, productId: p.id, format: 'Carousel', title: `Every angle of ${p.name}`, why: `It has ${p.photos.length} photos — perfect for a product-details carousel.` })
  }
  const noLifestyle = active.find((p) => p.photos.length > 0 && !p.photos.some((x) => x.view === 'lifestyle'))
  if (noLifestyle) {
    ideas.push({ id: `life-${noLifestyle.id}`, productId: noLifestyle.id, format: 'Feed Post', title: `Lifestyle shot of ${noLifestyle.name}`, why: 'No lifestyle photo yet — show it on a bag, phone or keys.' })
  }

  // Fill the rest with evergreen ideas, rotating daily so Home feels fresh.
  const day = Math.floor(now / DAY)
  for (let i = 0; ideas.length < max && i < EVERGREEN.length; i++) {
    const e = EVERGREEN[(day + i) % EVERGREEN.length]
    ideas.push({ ...e, id: `ev-${(day + i) % EVERGREEN.length}` })
  }
  return ideas.slice(0, max)
}
