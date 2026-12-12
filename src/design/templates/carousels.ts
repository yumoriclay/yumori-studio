import { artwork, body, border, deco, gradient, group, heading, logo, mask, page, pattern, photo, pill, script, shape, softShadow, solid, type TemplateDef } from './kit'

/** Multi-slide carousel templates (1080×1350 slides). */
const F = ['feed-portrait', 'feed-square']
const paperShadow = { shadow: { color: 'rgba(91,58,57,0.18)', blur: 24, x: 4, y: 12 } }
const sticker = { shadow: { color: 'rgba(91,58,57,0.25)', blur: 0, x: 6, y: 8 } }

/** "swipe →" hint used on cover slides. */
const swipe = (role: 'primary' | 'deep' = 'primary') => script('swipe →', 760, 1220, 280, { size: 56, align: 'right', paint: { color: role === 'primary' ? '#ab706d' : '#8a5654', role } })
const pageNo = (n: number, total: number) => body(`${n} / ${total}`, 90, 1250, 200, { size: 28, align: 'left', paint: { color: '#7d5b59' }, slideNumber: true, name: 'Page number' })

export const carousels: TemplateDef[] = [
  {
    id: 'car-sweet-details', name: 'Every Little Detail', category: 'Product Details', collection: 'sweet', formats: F, kind: 'carousel',
    build: () => [
      page(pattern('background', 'accent', 'dots', 64), [
        shape('scallop', 150, 140, 780, 780, 'surface', softShadow),
        photo(205, 195, 670, 670, mask('scallop')),
        deco('ribbon', 420, 100, 240, 'accent'),
        script('meet', 90, 960, 900, { size: 80 }),
        heading('Your Product Name', 90, 1040, 900, { size: 84, bind: 'product.name' }),
        swipe(),
      ]),
      page(solid('accent'), [
        photo(90, 90, 900, 900, { ...mask('rect', 60), ...border('surface', 18), label: 'Detail photo', view: 'detail' }),
        script('up close', 90, 1030, 900, { size: 84, paint: { color: '#fffaf6', role: 'surface' } }),
        body('Tell people about the tiny details — the glaze, the painted cheeks, the little charm.', 140, 1130, 800, { size: 34, paint: { color: '#5b3a39', role: 'text' } }),
        pageNo(2, 4),
      ]),
      page(pattern('background', 'accent', 'dots', 64), [
        shape('rect', 90, 120, 900, 1100, 'surface', { radius: 60, ...softShadow }),
        heading('The details', 140, 180, 800, { size: 76 }),
        ...[['Material', 'product.material', 'Polymer clay, UV resin'], ['Size', 'product.size', 'approx. 4 × 4 cm'], ['Color', 'product.color', 'Pink & cream']].flatMap(([label, bind, sample], i) => [
          body(label, 160, 360 + i * 200, 280, { size: 32, align: 'left', weight: 700, paint: { color: '#ab706d', role: 'primary' } }),
          body(sample, 440, 360 + i * 200, 480, { size: 34, align: 'left', bind: bind as 'product.material' }),
          shape('line', 160, 450 + i * 200, 760, 6, null, { strokeRole: 'accent', strokeWidth: 3, dash: true }),
        ]),
        deco('flower', 820, 1000, 140, 'accent', 12),
        pageNo(3, 4),
      ]),
      page(solid('primary'), [
        heading('Rp 45.000', 240, 360, 600, { size: 110, paint: { color: '#fffaf6', role: 'surface' }, bind: 'product.price' }),
        script('yours to keep', 90, 540, 900, { size: 84, paint: { color: '#fde3e0' } }),
        heading('Order via DM ♡', 290, 720, 500, { size: 44, paint: { color: '#8a5654', role: 'deep' }, bg: pill('surface', 40, 18) }),
        deco('heart', 180, 900, 120, 'accent', -12), deco('flower', 780, 880, 140, 'highlight', 10),
        logo(470, 1080, 140),
      ]),
    ],
  },
  {
    id: 'car-sky-lookbook', name: 'Cloud Collection Lookbook', category: 'New Arrival', collection: 'sky', formats: F, kind: 'carousel',
    build: () => [
      page(gradient('sky', 'accent2', 0), [
        deco('sparkle', 120, 140, 80, 'surface'), deco('star', 900, 180, 70, 'highlight'),
        script('new collection', 90, 220, 900, { size: 96, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 4 } }),
        heading('Dreamy\nClouds', 90, 360, 900, { size: 180, weight: 700, paint: { color: '#8a5654', role: 'deep' }, lineHeight: 0.92 }),
        deco('cloud', -60, 820, 520, 'surface'), deco('cloud', 560, 900, 560, 'surface'),
        swipe('deep'),
      ]),
      ...[1, 2, 3].map((n) => page(gradient('sky', 'background', 0), [
        shape('arch', 170, 110, 740, 860, 'surface', softShadow),
        photo(200, 140, 680, 800, { ...mask('arch'), label: `Piece ${n}`, view: n - 1 }),
        deco('cloud', n % 2 ? -40 : 760, 820, 320, 'surface'),
        heading(`Piece ${n} name`, 90, 1010, 900, { size: 70 }),
        body('A line about this piece', 140, 1105, 800, { size: 34 }),
        pageNo(n + 1, 5),
      ])),
      page(solid('accent2'), [
        { ...artwork('char-sleepy', 340, 240, 400, 400, 'Sleepy Yumori'), mask: 'rect' as const, radius: 60 },
        heading('Available now', 90, 720, 900, { size: 96 }),
        body('Tap the link in bio or send a DM to order.', 140, 860, 800, { size: 38 }),
        deco('cloud', 120, 1000, 300, 'surface'), deco('cloud', 640, 1040, 340, 'surface'),
        logo(470, 1180, 120),
      ]),
    ],
  },
  {
    id: 'car-journal-process', name: 'From Clay to Cutie', category: 'Behind the Scenes', collection: 'journal', formats: F, kind: 'carousel',
    build: () => {
      const steps = [['Shape', 'Every piece starts as a tiny ball of clay.'], ['Bake', 'Into the oven until it’s firm and strong.'], ['Paint', 'Cheeks, eyes and tiny details by hand.'], ['Glaze', 'A glossy coat so it lasts for years.']]
      return [
        page(pattern('background', 'primary', 'grid', 54), [
          script('behind the scenes', 90, 160, 900, { size: 84 }),
          heading('From Clay\nto Cutie', 90, 280, 900, { size: 150, lineHeight: 0.95 }),
          ...group(
            { ...shape('rect', 300, 650, 480, 560, 'surface', { radius: 6, ...paperShadow }), rotation: -4 },
            { ...photo(328, 678, 424, 424, { label: 'Finished piece' }), rotation: -4 },
          ),
          deco('washi-pink', 440, 620, 220, 'accent', 6),
          swipe(),
        ]),
        ...steps.map(([title, text], i) => page(pattern('background', 'primary', 'grid', 54), [
          ...group(
            { ...shape('rect', 150, 100, 780, 880, 'surface', { radius: 6, ...paperShadow }), rotation: i % 2 ? 3 : -3 },
            { ...photo(190, 140, 700, 700, { label: `Step ${i + 1} photo`, view: 'detail' }), rotation: i % 2 ? 3 : -3 },
          ),
          deco(i % 2 ? 'washi-lavender' : 'washi-pink', 420, 70, 240, i % 2 ? 'accent2' : 'accent', i % 2 ? -5 : 5),
          ...group(
            shape('ellipse', 90, 1010, 120, 120, 'accent', { strokeRole: 'primary', strokeWidth: 4 }),
            heading(String(i + 1), 90, 1035, 120, { size: 60 }),
          ),
          heading(title, 240, 1020, 700, { size: 76, align: 'left' }),
          body(text, 240, 1120, 760, { size: 34, align: 'left' }),
        ])),
      ]
    },
  },
  {
    id: 'car-journal-howto', name: 'How to Order (Guide)', category: 'Custom Order', collection: 'journal', formats: F, kind: 'carousel',
    build: () => [
      page(solid('accent2'), [
        shape('rect', 110, 120, 860, 1110, 'surface', { radius: 14, rotation: -2, ...paperShadow }),
        deco('washi-pink', 400, 80, 280, 'accent', 3),
        script('custom order guide', 160, 230, 760, { size: 80, rotation: -2 }),
        heading('Your Own\nLittle Clay\nFriend', 160, 360, 760, { size: 120, rotation: -2, lineHeight: 0.98 }),
        { ...artwork('char-cape', 620, 860, 300, 300, 'Yumori with Cape'), mask: 'rect' as const, radius: 60 },
        swipe('deep'),
      ]),
      ...[['Send your idea', 'A photo, drawing or description via DM.'], ['We sketch & quote', 'Sizes, colours and price, agreed together.'], ['Handmade for you', 'Ready in about 7–14 days, packed with love.']].map(([t, d], i) => page(solid('accent2'), [
        shape('rect', 110, 120, 860, 1110, 'surface', { radius: 14, rotation: i % 2 ? 2 : -2, ...paperShadow }),
        heading(`Step ${i + 1}`, 160, 200, 760, { size: 56, paint: { color: '#ab706d', role: 'primary' }, rotation: i % 2 ? 2 : -2 }),
        heading(t, 160, 285, 760, { size: 68, rotation: i % 2 ? 2 : -2 }),
        photo(240, 420, 600, 540, { ...mask('rect', 24), label: `Step ${i + 1} photo`, view: i === 0 ? 'detail' : i === 1 ? 'closeup' : 'packaging', rotation: i % 2 ? 2 : -2 }),
        body(d, 160, 1020, 760, { size: 38, rotation: i % 2 ? 2 : -2 }),
      ])),
      page(solid('accent2'), [
        shape('rect', 110, 120, 860, 1110, 'surface', { radius: 14, rotation: 2, ...paperShadow }),
        heading('Ready?', 160, 300, 760, { size: 140, rotation: 2 }),
        heading('DM “CUSTOM” ♡', 290, 560, 500, { size: 46, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary', 40, 18), rotation: 2 }),
        body('Slots are limited each month.', 160, 720, 760, { size: 36, rotation: 2 }),
        logo(470, 900, 140),
      ]),
    ],
  },
  {
    id: 'car-wonder-bundle', name: 'Mix & Match Bundle', category: 'Promotion', collection: 'wonderland', formats: F, kind: 'carousel',
    build: () => [
      page(pattern('highlight', 'surface', 'dots', 70), [
        script('pick any 3', 90, 160, 900, { size: 96 }),
        heading('Bundle\nDeal', 90, 280, 900, { size: 190, weight: 700, paint: { color: '#ab706d', role: 'primary' }, lineHeight: 0.9 }),
        ...group(
          shape('scallop', 380, 760, 320, 320, 'accent', { strokeRole: 'primary', strokeWidth: 6, ...sticker }),
          heading('Rp 120K', 400, 870, 280, { size: 64, weight: 700, rotation: -6 }),
        ),
        deco('mushroom', 120, 900, 180, 'accent', -10), deco('mushroom', 800, 920, 160, 'accent2', 10),
        swipe(),
      ]),
      ...[0, 1, 2].map((n) => page(solid(n === 1 ? 'accent2' : n === 2 ? 'accent' : 'fresh'), [
        shape('blob', 120, 110, 840, 840, 'surface', sticker),
        photo(170, 160, 740, 740, { ...mask('blob'), label: `Option ${n + 1}`, view: n }),
        heading(`Option ${n + 1}`, 90, 1010, 900, { size: 76 }),
        body('Name of this piece', 140, 1110, 800, { size: 36 }),
        pageNo(n + 2, 5),
      ])),
      page(pattern('fresh', 'surface', 'gingham', 70), [
        shape('rect', 120, 220, 840, 900, 'surface', { radius: 70, ...sticker }),
        heading('How it works', 170, 290, 740, { size: 80 }),
        body('1. Choose any 3 charms\n2. Send the list via DM\n3. Pay Rp 120.000 — save more!', 200, 450, 680, { size: 44, align: 'left', lineHeight: 1.7 }),
        heading('limited time ✦', 340, 900, 400, { size: 40, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary', 30, 14) }),
        deco('leaf', 830, 160, 120, 'fresh', 20),
      ]),
    ],
  },
  {
    id: 'car-wonder-love', name: 'Happy Customers Wall', category: 'Customer Love', collection: 'wonderland', formats: F, kind: 'carousel',
    build: () => [
      page(solid('accent'), [
        heading('Thank you\nfor the love!', 90, 180, 900, { size: 120, weight: 700, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 6 }, lineHeight: 0.98 }),
        { ...artwork('char-teacup', 330, 560, 420, 420, 'Yumori in Teacup'), mask: 'rect' as const, radius: 60 },
        deco('heart', 150, 640, 120, 'surface', -12), deco('heart', 820, 700, 100, 'surface', 12),
        swipe('deep'),
      ]),
      ...[1, 2, 3].map((n) => page(pattern('background', 'accent', 'dots', 64), [
        shape('heart', 150, 90, 780, 720, 'surface', sticker),
        photo(230, 170, 620, 560, { ...mask('heart'), label: `Customer photo ${n}`, view: 'lifestyle' }),
        ...group(deco('star', 340, 860, 70, 'highlight'), deco('star', 420, 860, 70, 'highlight'), deco('star', 500, 860, 70, 'highlight'), deco('star', 580, 860, 70, 'highlight'), deco('star', 660, 860, 70, 'highlight')),
        body('“Paste a lovely review here.”', 140, 960, 800, { size: 42, italic: true }),
        script('— @customer', 140, 1080, 800, { size: 56 }),
        pageNo(n + 1, 4),
      ])),
    ],
  },
]

