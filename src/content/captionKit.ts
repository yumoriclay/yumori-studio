/**
 * Built-in caption writer: works with no AI service.
 * A caption = opener (tone) + body (category) + optional dreamy line + product details + CTA + sign-off.
 * Placeholders: {name} {price} {material} {color} {size} {short} {category}.
 * A line whose placeholder has no value is dropped, so captions never show "{price}".
 */
import type { CaptionCategory, CaptionLang, CaptionTone } from './types'

type L = 'id' | 'en'
type Lines = Record<L, string[]>

export interface CaptionProduct {
  name?: string
  price?: string
  material?: string
  color?: string
  size?: string
  short?: string
  category?: string
}

/* ───────────── Tone pieces ───────────── */

const OPENERS: Record<CaptionTone, Lines> = {
  friendly: {
    id: ['Halo, teman-teman! 🌷', 'Hai semuanya! ☺️', 'Selamat pagi dari meja kerja kecil kami 🌼', 'Halo lagi! 🤍'],
    en: ['Hello, friends! 🌷', 'Hi everyone! ☺️', 'Good morning from our little worktable 🌼', 'Hello again! 🤍'],
  },
  cute: {
    id: ['Haiii~ 🎀✨', 'Psst… ada yang imut nih 🍄💕', 'Kyaa, akhirnya! 🌸', 'Halo halo, cutie! 🐰🎀'],
    en: ['Hiii~ 🎀✨', 'Psst… something tiny and cute is here 🍄💕', 'Eek, finally! 🌸', 'Hello hello, cutie! 🐰🎀'],
  },
  dreamy: {
    id: ['Di antara awan dan cahaya pagi… ☁️', 'Ada cerita kecil yang ingin kami bagikan 🌙', 'Pelan-pelan, satu per satu, dibentuk dengan hati ✨'],
    en: ['Somewhere between the clouds and the morning light… ☁️', 'There is a little story we want to share 🌙', 'Slowly, one by one, shaped by hand ✨'],
  },
  promo: {
    id: ['✨ KABAR BAIK! ✨', '📣 Jangan sampai ketinggalan!', '🎀 Spesial minggu ini!'],
    en: ['✨ GOOD NEWS! ✨', '📣 Don\'t miss this!', '🎀 Special this week!'],
  },
  minimal: { id: [''], en: [''] },
}

const SIGNOFFS: Record<CaptionTone, Lines> = {
  friendly: { id: ['Terima kasih sudah mampir 🤍', 'Semoga harimu menyenangkan 🌷'], en: ['Thanks for stopping by 🤍', 'Have a lovely day 🌷'] },
  cute: { id: ['Peluk virtual dari YUMORI 🧸💕', 'Sampai jumpa di postingan berikutnya~ 🍄'], en: ['Virtual hugs from YUMORI 🧸💕', 'See you in the next post~ 🍄'] },
  dreamy: { id: ['Dibuat dengan tangan, dengan sepenuh hati. ☁️', 'Semoga ia membawa sedikit keajaiban ke harimu. 🌙'], en: ['Made by hand, made with heart. ☁️', 'May it bring a little magic to your day. 🌙'] },
  promo: { id: ['Stok terbatas, ya! 💨'], en: ['Limited pieces only! 💨'] },
  minimal: { id: [''], en: [''] },
}

/* ───────────── Category bodies ───────────── */

const BODY: Record<CaptionCategory, Lines> = {
  daily: {
    id: [
      'Hari ini kami mau memperkenalkan {name} — {short}',
      '{name} siap menemani harimu. Kecil, lucu, dan dibuat satu per satu dengan tangan.',
      'Satu karya kecil untuk hari ini: {name}. Setiap detailnya dibentuk pelan-pelan supaya hasilnya rapi dan manis.',
    ],
    en: [
      'Today we\'d love to introduce {name} — {short}',
      '{name} is ready to keep you company. Tiny, cute and handmade one by one.',
      'Today\'s little piece: {name}. Every detail is shaped slowly so it turns out neat and sweet.',
    ],
  },
  'new-arrival': {
    id: [
      'Teman baru telah tiba! Kenalkan {name} 🆕',
      'Koleksi terbaru kami sudah datang: {name}. {short}',
      'Baru keluar dari oven dan sudah siap pulang ke rumah barunya — {name}!',
    ],
    en: [
      'A new friend has arrived! Meet {name} 🆕',
      'Our newest piece is here: {name}. {short}',
      'Fresh out of the oven and ready for a new home — {name}!',
    ],
  },
  restock: {
    id: [
      '{name} sudah kembali! Terima kasih sudah sabar menunggu 🥹',
      'RESTOCK! {name} yang banyak dicari akhirnya tersedia lagi.',
      'Kalian minta, kami buat lagi — {name} sudah restock!',
    ],
    en: [
      '{name} is back! Thank you for waiting so patiently 🥹',
      'RESTOCK! The much-requested {name} is available again.',
      'You asked, we made more — {name} is back in stock!',
    ],
  },
  'best-seller': {
    id: [
      'Favorit kalian semua: {name} 🏆',
      'Ternyata {name} jadi salah satu yang paling disayang. Kami bisa mengerti kenapa 🥰',
      '{name} tetap jadi primadona di toko kecil kami.',
    ],
    en: [
      'Everyone\'s favourite: {name} 🏆',
      '{name} turned out to be one of the most loved pieces. We can see why 🥰',
      '{name} is still the star of our little shop.',
    ],
  },
  'custom-order': {
    id: [
      'Mau versi spesialmu sendiri? Kami menerima custom order — warna, ukuran, bahkan karakter kesayanganmu.',
      'Custom order ini dibuat khusus untuk seseorang yang spesial. Kamu juga bisa punya punyamu sendiri!',
      'Ceritakan idemu, dan kami bentuk jadi karya kecil yang hanya ada satu di dunia.',
    ],
    en: [
      'Want your own special version? We take custom orders — colours, sizes, even your favourite character.',
      'This custom piece was made for someone special. You can have your very own too!',
      'Tell us your idea and we\'ll shape it into a tiny one-of-a-kind piece.',
    ],
  },
  bts: {
    id: [
      'Intip proses di balik layar: dari segumpal clay sampai jadi {name}.',
      'Begini cara kami membuat setiap karya — pelan, detail, dan penuh cinta.',
      'Meja kerja hari ini: berantakan sedikit, tapi hasilnya manis 🫶',
    ],
    en: [
      'A peek behind the scenes: from a lump of clay to {name}.',
      'This is how we make every piece — slow, detailed and full of love.',
      'Today\'s worktable: a little messy, but the result is sweet 🫶',
    ],
  },
  promo: {
    id: [
      'Ada promo spesial untuk {name}!',
      'Saatnya bawa pulang {name} dengan harga spesial.',
      'Promo kecil untuk kalian yang sudah lama mengincar {name} 🎁',
    ],
    en: [
      'A special offer on {name}!',
      'Time to take {name} home at a special price.',
      'A little treat for everyone who has had their eye on {name} 🎁',
    ],
  },
  thanks: {
    id: [
      'Terima kasih banyak untuk semua yang sudah membawa pulang karya kami 🥹💕',
      'Melihat {name} sampai di tangan kalian selalu bikin hati hangat.',
      'Setiap pesan dan foto dari kalian berarti banyak untuk toko kecil ini. Terima kasih!',
    ],
    en: [
      'Thank you so much to everyone who has taken our pieces home 🥹💕',
      'Seeing {name} arrive in your hands always warms our hearts.',
      'Every message and photo from you means so much to this little shop. Thank you!',
    ],
  },
  story: {
    id: [
      'Setiap karya kami berawal dari sketsa kecil di buku catatan. {name} pun begitu.',
      'Dulu, YUMORI hanya hobi di sudut kamar. Sekarang, setiap karya membawa sedikit cerita kami ke rumah kalian.',
      'Ada hari-hari ketika clay tidak mau menurut. Tapi justru dari situ kami belajar sabar — dan lahirlah {name}.',
    ],
    en: [
      'Every piece starts as a small sketch in our notebook. {name} did too.',
      'YUMORI began as a hobby in the corner of a room. Now every piece carries a bit of our story to your home.',
      'Some days the clay just won\'t listen. That\'s where we learned patience — and how {name} was born.',
    ],
  },
  intro: {
    id: [
      'Kenalan yuk dengan {name}! {short}',
      'Ini dia {name}, dibuat dengan tangan dari {material}.',
      '{name}: kecil, lucu, dan siap menemani meja, tas, atau rak kesayanganmu.',
    ],
    en: [
      'Let\'s meet {name}! {short}',
      'Here is {name}, handmade from {material}.',
      '{name}: tiny, cute and ready for your desk, bag or favourite shelf.',
    ],
  },
}

/** Extra imagery for the dreamy tone. */
const DREAMY: Record<CaptionCategory, Lines> = {
  daily: { id: ['Seperti potongan kecil dari negeri dongeng yang tertinggal di mejamu.'], en: ['Like a tiny piece of a fairytale left on your desk.'] },
  'new-arrival': { id: ['Ia datang bersama angin musim semi dan sedikit taburan bintang.'], en: ['It arrived with a spring breeze and a sprinkle of stars.'] },
  restock: { id: ['Seperti bunga yang mekar lagi setelah musim hujan.'], en: ['Like a flower blooming again after the rainy season.'] },
  'best-seller': { id: ['Mungkin karena ia membawa rasa hangat yang sulit dijelaskan.'], en: ['Maybe it\'s the warmth it carries, hard to put into words.'] },
  'custom-order': { id: ['Setiap custom order adalah mimpi kecil yang kami bantu wujudkan.'], en: ['Every custom order is a small dream we help come true.'] },
  bts: { id: ['Di antara debu clay dan cahaya sore, keajaiban kecil terjadi.'], en: ['Between clay dust and afternoon light, small magic happens.'] },
  promo: { id: ['Anggap saja ini hadiah kecil dari kami untukmu.'], en: ['Think of it as a little gift from us to you.'] },
  thanks: { id: ['Kalian adalah alasan toko kecil ini terus bermimpi.'], en: ['You are the reason this little shop keeps dreaming.'] },
  story: { id: ['Dan cerita ini masih terus berlanjut, bersama kalian.'], en: ['And this story is still being written, together with you.'] },
  intro: { id: ['Seolah ia baru saja turun dari awan untuk menyapamu.'], en: ['As if it just floated down from the clouds to say hello.'] },
}

const PROMO_LINES: Lines = {
  id: ['Harga: {price}', 'Hanya sampai stok habis — siapa cepat dia dapat!'],
  en: ['Price: {price}', 'Only while stock lasts — first come, first served!'],
}

/** Caption types that list the product's material, colour, size and price. */
const WITH_DETAILS = new Set<CaptionCategory>(['daily', 'new-arrival', 'restock', 'best-seller', 'promo', 'intro'])

const DETAIL_LABELS: Record<L, Record<'material' | 'color' | 'size' | 'price', string>> = {
  id: { material: 'Bahan', color: 'Warna', size: 'Ukuran', price: 'Harga' },
  en: { material: 'Material', color: 'Colour', size: 'Size', price: 'Price' },
}

/* ───────────── CTAs ───────────── */

export const CTAS: Record<CaptionCategory, Lines> = {
  daily: { id: ['Klik link di bio untuk order 🛒', 'DM kami untuk info lebih lanjut 💌', 'Simpan postingan ini biar nggak lupa 📌'], en: ['Tap the link in bio to order 🛒', 'DM us for details 💌', 'Save this post so you don\'t forget 📌'] },
  'new-arrival': { id: ['Order sekarang lewat link di bio ✨', 'Komen "MAU" kalau kamu suka! 💕', 'Tag temanmu yang pasti suka ini 👀'], en: ['Order now via the link in bio ✨', 'Comment "WANT" if you love it! 💕', 'Tag a friend who\'d love this 👀'] },
  restock: { id: ['Stok terbatas — amankan sekarang lewat link di bio!', 'Nyalakan notifikasi biar nggak ketinggalan restock berikutnya 🔔', 'DM untuk order ya 💌'], en: ['Limited stock — grab yours via the link in bio!', 'Turn on notifications so you don\'t miss the next restock 🔔', 'DM us to order 💌'] },
  'best-seller': { id: ['Belum punya? Cek link di bio 🛒', 'Ceritakan di komentar, kamu tim yang mana? 💬', 'Tag teman yang harus punya ini!'], en: ['Don\'t have one yet? Check the link in bio 🛒', 'Tell us in the comments: which one is your favourite? 💬', 'Tag a friend who needs this!'] },
  'custom-order': { id: ['DM kami untuk konsultasi custom order 💌', 'Isi form custom order di link bio ✍️', 'Slot custom bulan ini terbatas, yuk DM sekarang!'], en: ['DM us to talk about a custom order 💌', 'Fill in the custom order form in our bio ✍️', 'Custom slots this month are limited — DM us now!'] },
  bts: { id: ['Mau lihat proses lainnya? Follow kami ya 🍄', 'Komen bagian mana yang paling kamu suka!', 'Simpan video ini untuk inspirasi ✨'], en: ['Want to see more of the process? Follow us 🍄', 'Comment which part you liked best!', 'Save this for inspiration ✨'] },
  promo: { id: ['Order sekarang lewat link di bio sebelum promo berakhir!', 'DM "PROMO" untuk klaim 🎁', 'Bagikan ke teman supaya mereka nggak ketinggalan!'], en: ['Order via the link in bio before the offer ends!', 'DM "PROMO" to claim 🎁', 'Share with a friend so they don\'t miss out!'] },
  thanks: { id: ['Tag kami di fotomu ya, kami senang sekali melihatnya 📸', 'Ceritakan pengalamanmu di komentar 💬', 'Terima kasih sudah mendukung karya lokal 🤍'], en: ['Tag us in your photos — we love seeing them 📸', 'Share your experience in the comments 💬', 'Thank you for supporting handmade 🤍'] },
  story: { id: ['Ceritakan juga kisahmu di komentar 💬', 'Follow untuk cerita kecil lainnya 🍄', 'Simpan kalau ceritanya menyentuh hatimu 🤍'], en: ['Share your own story in the comments 💬', 'Follow for more little stories 🍄', 'Save this if it touched your heart 🤍'] },
  intro: { id: ['Cek detailnya di link bio 🛒', 'DM untuk tanya-tanya ya 💌', 'Komen emoji 🍄 kalau kamu suka!'], en: ['See the details via the link in bio 🛒', 'DM us with any questions 💌', 'Comment 🍄 if you like it!'] },
}

/* ───────────── Generator ───────────── */

const pick = <T,>(arr: T[], seed: number, salt = 0) => arr[Math.abs(seed * 7 + salt * 13) % arr.length]

function fill(line: string, p: CaptionProduct, lang: L): string | null {
  // An optional short description at the end of a sentence just disappears when empty.
  if (!p.short?.trim() && line.includes('{short}')) {
    line = line.replace(/\s*[—-]?\s*\{short\}\s*$/, '')
    if (!/[.!?…)\p{Extended_Pictographic}]$/u.test(line)) line += '.'
  }
  let missing = false
  const out = line.replace(/\{(\w+)\}/g, (_, k: keyof CaptionProduct) => {
    const v = p[k]?.trim()
    if (v) return v
    if (k === 'name') return lang === 'id' ? 'karya kecil ini' : 'this little piece'
    missing = true
    return ''
  })
  if (missing) return null
  return out.trim().replace(/^([a-z])/, (m) => m.toUpperCase())
}

export interface CaptionOptions {
  category: CaptionCategory
  lang: CaptionLang
  tone: CaptionTone
  product?: CaptionProduct
  /** Different numbers give different versions. */
  variant?: number
  /** Include a call to action (default true). */
  cta?: boolean
}

function oneLanguage(o: CaptionOptions, lang: L): string {
  const v = o.variant ?? 0
  const p = o.product ?? {}
  const parts: string[] = []
  const add = (s: string | null | undefined) => { if (s && s.trim()) parts.push(s.trim()) }

  if (o.tone === 'minimal') {
    add(fill(pick(BODY[o.category][lang], v).split(/(?<=[.!?])\s/)[0], p, lang))
    if (p.price) add(`— ${p.price}`)
    if (o.cta !== false) add(pick(CTAS[o.category][lang], v, 2).replace(/\s*\p{Extended_Pictographic}.*$/u, ''))
    return parts.join('\n')
  }

  add(pick(OPENERS[o.tone][lang], v, 1))
  add(fill(pick(BODY[o.category][lang], v), p, lang))
  if (o.tone === 'dreamy') add(pick(DREAMY[o.category][lang], v))

  const details = (['material', 'color', 'size'] as const)
    .filter((k) => p[k]?.trim())
    .map((k) => `${o.tone === 'cute' ? '🎀' : '✿'} ${DETAIL_LABELS[lang][k]}: ${p[k]!.trim()}`)
  if (p.price && o.tone !== 'promo') details.push(`${o.tone === 'cute' ? '🎀' : '✿'} ${DETAIL_LABELS[lang].price}: ${p.price}`)
  if (details.length && WITH_DETAILS.has(o.category)) add(details.join('\n'))

  if (o.tone === 'promo') for (const l of PROMO_LINES[lang]) add(fill(l, p, lang))
  if (o.cta !== false) add(pick(CTAS[o.category][lang], v, 2))
  add(pick(SIGNOFFS[o.tone][lang], v, 3))
  return parts.join('\n\n')
}

export function generateCaption(o: CaptionOptions): string {
  if (o.lang === 'both') return `${oneLanguage(o, 'id')}\n\n· · · 🇬🇧 · · ·\n\n${oneLanguage(o, 'en')}`
  return oneLanguage(o, o.lang)
}

export function ctaSuggestions(category: CaptionCategory, lang: CaptionLang): string[] {
  if (lang === 'both') return CTAS[category].id.map((id, i) => `${id} / ${CTAS[category].en[i]}`)
  return CTAS[category][lang]
}

/* ───────────── Hashtags ───────────── */

export const HASHTAG_LIMIT = 5

const BRAND_TAGS = ['yumoriclay', 'yumori']
const CRAFT_TAGS = ['clayart', 'handmadeclay', 'polymerclay', 'handmadeindonesia', 'clayindonesia', 'kerajinantangan', 'handmadewithlove', 'claycharms', 'miniatureart', 'smallbusinessindonesia']
const CATEGORY_TAGS: Record<CaptionCategory, string[]> = {
  daily: ['dailyclay', 'cutethings'],
  'new-arrival': ['newarrival', 'produkbaru'],
  restock: ['restock', 'backinstock'],
  'best-seller': ['bestseller', 'favorit'],
  'custom-order': ['customorder', 'personalizedgift', 'kadoulangtahun'],
  bts: ['behindthescenes', 'claymaking', 'processvideo'],
  promo: ['promo', 'giftideas'],
  thanks: ['customerlove', 'testimoni'],
  story: ['smallbusinessstory', 'makerlife'],
  intro: ['cuteaccessories', 'giftideas'],
}
const TONE_TAGS: Record<CaptionTone, string[]> = {
  friendly: ['lokalpride'],
  cute: ['kawaii', 'cuteaesthetic'],
  dreamy: ['dreamyaesthetic', 'pastelaesthetic'],
  promo: ['shoplocal'],
  minimal: [],
}

export function toTag(word: string): string {
  return word.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
}

/** Splits typed hashtags ("#a #b, c") into clean tags without "#". */
export function parseTags(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of text.split(/[\s,]+/)) {
    const t = raw.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '')
    if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t) }
  }
  return out
}

export const formatTags = (tags: string[]) => tags.map((t) => `#${t}`).join(' ')

/** Ordered by importance: brand first, then the post's subject, then reach tags. */
export function generateHashtags(o: { category: CaptionCategory; tone: CaptionTone; product?: CaptionProduct; count?: number; variant?: number }): string[] {
  const p = o.product ?? {}
  const subject = [p.category, p.name?.split(/\s+/).slice(-1)[0], p.material].map((w) => (w ? toTag(w) : '')).filter((t) => t.length >= 3 && t.length <= 24)
  const rot = (arr: string[]) => { const n = arr.length ? (o.variant ?? 0) % arr.length : 0; return [...arr.slice(n), ...arr.slice(0, n)] }
  const ordered = [BRAND_TAGS[0], ...CATEGORY_TAGS[o.category].slice(0, 1), ...subject, ...rot(CATEGORY_TAGS[o.category].slice(1)), ...rot(TONE_TAGS[o.tone]), BRAND_TAGS[1], ...rot(CRAFT_TAGS)]
  const seen = new Set<string>()
  return ordered.filter((t) => t && !seen.has(t) && (seen.add(t), true)).slice(0, o.count ?? HASHTAG_LIMIT)
}
