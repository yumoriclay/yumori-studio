import { artwork, body, border, deco, group, heading, logo, mask, page, pattern, photo, pill, script, shape, softShadow, solid, type TemplateDef } from './kit'

const F = ['feed-portrait', 'feed-square']
const paperShadow = { shadow: { color: 'rgba(91,58,57,0.18)', blur: 24, x: 4, y: 12 } }

/** A polaroid: white card + photo + caption area, grouped. */
function polaroid(x: number, y: number, w: number, rotation: number, label = 'Product photo', view: 'main' | 'detail' | 'lifestyle' | number = 'main') {
  const pad = w * 0.06
  const ph = w - pad * 2
  return group(
    { ...shape('rect', x, y, w, w * 1.18, 'surface', { radius: 6, ...paperShadow }), rotation },
    { ...photo(x + pad, y + pad, ph, ph, { label, view }), rotation },
  )
}

export const journal: TemplateDef[] = [
  {
    id: 'journal-daily-polaroid', name: 'Taped Polaroid', category: 'Daily Product', collection: 'journal', formats: F,
    build: () => page(pattern('background', 'primary', 'grid', 54), [
      // A polaroid rotated as one unit: card + photo share the same centre.
      { ...shape('rect', 150, 120, 780, 920, 'surface', { radius: 8, ...paperShadow }), rotation: -3 },
      { ...photo(195, 165, 690, 690), rotation: -3 },
      { ...script('Your Product Name', 190, 880, 700, { size: 72, bind: 'product.name', paint: { color: '#5b3a39', role: 'text' } }), rotation: -3 },
      deco('washi-pink', 430, 80, 240, 'accent', 4),
      deco('washi-lavender', 820, 960, 200, 'accent2', -30),
      deco('label-tag', 660, 1080, 370, 'surface', 4),
      { ...heading('Rp 45.000', 655, 1093, 380, { size: 46, paint: { color: '#8a5654', role: 'deep' }, bind: 'product.price' }), rotation: 4 },
      body('handmade · one of a kind', 100, 1130, 520, { size: 32, align: 'left', paint: { color: '#7d5b59' } }),
      deco('sparkle', 90, 160, 60, 'accent'),
      logo(100, 1210, 100),
    ]),
  },
  {
    id: 'journal-restock-ticket', name: 'Restock Ticket', category: 'Restock', collection: 'journal', formats: F,
    build: () => page(pattern('accent2', 'surface', 'grid', 60), [
      shape('ticket', 90, 150, 900, 1050, 'surface', { radius: 30, ...paperShadow }),
      shape('line', 140, 860, 800, 10, null, { strokeRole: 'primary', strokeWidth: 4, dash: true }),
      photo(160, 220, 760, 580, mask('rect', 20)),
      ...group(
        shape('ellipse', 760, 120, 230, 230, null, { strokeRole: 'primary', strokeWidth: 6, rotation: 12 }),
        heading('BACK\nIN\nSTOCK', 775, 160, 200, { size: 40, weight: 700, lineHeight: 0.95, paint: { color: '#ab706d', role: 'primary' }, rotation: 12 }),
      ),
      heading('Your Product Name', 150, 900, 780, { size: 66, bind: 'product.name' }),
      script('grab yours before they run out!', 150, 1000, 780, { size: 52 }),
      heading('Rp 45.000', 390, 1080, 300, { size: 40, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary'), bind: 'product.price' }),
      deco('washi-pink', 80, 110, 220, 'accent', -18),
    ]),
  },
  {
    id: 'journal-best-notebook', name: 'Notebook Favourite', category: 'Best Seller', collection: 'journal', formats: F,
    build: () => page(solid('background'), [
      shape('rect', 60, 60, 960, 1230, 'surface', { radius: 24, ...paperShadow }),
      ...Array.from({ length: 11 }, (_, i) => shape('line', 560, 330 + i * 80, 400, 8, null, { strokeRole: 'accent2', strokeWidth: 3, name: 'ruled line' })),
      photo(100, 100, 420, 1150, { ...mask('rect', 18) }),
      deco('washi-lavender', 210, 70, 200, 'accent2', -6),
      script('customer favourite', 560, 110, 420, { size: 64, align: 'left' }),
      heading('Your Product Name', 560, 200, 420, { size: 58, align: 'left', bind: 'product.name' }),
      body('✓ handmade one by one\n✓ glossy & durable finish\n✓ gift-ready packaging', 560, 400, 420, { size: 36, align: 'left', lineHeight: 2.2 }),
      body('A tiny clay friend, handmade with love.', 560, 800, 420, { size: 32, align: 'left', paint: { color: '#7d5b59' }, bind: 'product.shortDescription' }),
      heading('Rp 45.000', 560, 1020, 300, { size: 42, align: 'left', paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary'), bind: 'product.price' }),
      deco('heart', 880, 1140, 90, 'accent', 12),
    ]),
  },
  {
    id: 'journal-details-callouts', name: 'Annotated Details', category: 'Product Details', collection: 'journal', formats: F,
    build: () => page(pattern('background', 'primary', 'grid', 54), [
      heading('the little details', 90, 70, 900, { size: 66, font: { family: 'Caveat Variable', role: 'accent' }, paint: { color: '#ab706d', role: 'primary' } }),
      photo(250, 200, 580, 720, { ...mask('rect', 300), ...border('surface', 16), ...softShadow }),
      ...group(deco('label-tag', 40, 300, 300, 'surface', -4), body('Polymer clay', 70, 335, 240, { size: 30, bind: 'product.material', rotation: -4 })),
      shape('line', 300, 400, 120, 10, null, { strokeRole: 'primary', strokeWidth: 3, dash: true, rotation: 20 }),
      ...group(deco('label-tag', 740, 520, 300, 'surface', 5), body('5 × 4.5 cm', 770, 555, 240, { size: 30, bind: 'product.size', rotation: 5 })),
      shape('line', 680, 610, 110, 10, null, { strokeRole: 'primary', strokeWidth: 3, dash: true, rotation: -15 }),
      ...group(deco('label-tag', 60, 760, 300, 'surface', 3), body('Pink & cream', 90, 795, 240, { size: 30, bind: 'product.color', rotation: 3 })),
      heading('Your Product Name', 90, 980, 900, { size: 70, bind: 'product.name' }),
      body('Handmade, so each piece is a little different ♡', 140, 1080, 800, { size: 32 }),
      deco('washi-pink', 430, 180, 220, 'accent', -4),
      logo(480, 1180, 120),
    ]),
  },
  {
    id: 'journal-custom-steps', name: 'How to Order', category: 'Custom Order', collection: 'journal', formats: F,
    build: () => page(pattern('surface', 'accent2', 'grid', 54), [
      script('custom order guide', 90, 80, 900, { size: 70 }),
      heading('How to Order', 90, 160, 900, { size: 104 }),
      ...[0, 1, 2].flatMap((i) => [
        shape('ellipse', 110, 360 + i * 230, 130, 130, i === 0 ? 'accent' : i === 1 ? 'accent2' : 'highlight', { strokeRole: 'primary', strokeWidth: 4 }),
        heading(String(i + 1), 110, 390 + i * 230, 130, { size: 64 }),
        heading(['Send your idea', 'We sketch & quote', 'Made by hand for you'][i], 280, 360 + i * 230, 520, { size: 46, align: 'left' }),
        body(['A photo, drawing or description via DM.', 'Size, colours and price, agreed together.', 'Ready in about 7–14 days, packed with love.'][i], 280, 425 + i * 230, 520, { size: 30, align: 'left' }),
      ]),
      { ...shape('rect', 790, 380, 230, 270, 'surface', { radius: 6, ...paperShadow }), rotation: 6 },
      { ...photo(805, 395, 200, 200, { label: 'Example' }), rotation: 6 },
      deco('washi-pink', 830, 350, 150, 'accent', -10),
      heading('DM @yumoriclay.id', 300, 1110, 480, { size: 40, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary', 36, 18) }),
      artwork('mascot', 830, 1080, 200, 144, 'Yumori mascot'),
    ]),
  },
  {
    id: 'journal-bts-film', name: 'Studio Scrapbook', category: 'Behind the Scenes', collection: 'journal', formats: F,
    build: () => page(solid('background'), [
      ...polaroid(80, 100, 460, -6, 'Studio photo 1', 'lifestyle'),
      ...polaroid(540, 220, 440, 5, 'Studio photo 2', 'detail'),
      ...polaroid(240, 700, 420, -2, 'Studio photo 3', 'main'),
      deco('washi-pink', 220, 70, 200, 'accent', 8),
      deco('washi-lavender', 680, 190, 180, 'accent2', -6),
      deco('washi-pink', 380, 670, 170, 'accent', 3),
      script('a peek into\nthe studio', 680, 860, 380, { size: 72, align: 'left', rotation: -4 }),
      deco('heart', 860, 1100, 90, 'accent', 10),
      body('#behindthescenes', 680, 1060, 380, { size: 30, align: 'left', paint: { color: '#7d5b59' } }),
    ]),
  },
  {
    id: 'journal-promo-coupon', name: 'Coupon Cut-out', category: 'Promotion', collection: 'journal', formats: F,
    build: () => page(pattern('accent', 'surface', 'grid', 60), [
      photo(90, 90, 900, 600, { ...mask('rect', 30), ...border('surface', 16), ...softShadow }),
      shape('ticket', 90, 760, 900, 460, 'surface', { radius: 24, ...paperShadow }),
      shape('rect', 120, 790, 840, 400, null, { radius: 14, strokeRole: 'primary', strokeWidth: 4, dash: true }),
      script('a little treat for you', 150, 820, 780, { size: 58 }),
      heading('10% OFF', 150, 900, 780, { size: 140, weight: 700 }),
      heading('CODE: SWEETCLAY', 340, 1080, 400, { size: 34, paint: { color: '#8a5654', role: 'deep' }, bg: pill('highlight', 26, 14) }),
      deco('washi-lavender', 420, 730, 240, 'accent2', -2),
    ]),
  },
  {
    id: 'journal-announce-letter', name: 'Little Letter', category: 'Announcement', collection: 'journal', formats: F,
    build: () => page(solid('accent2'), [
      { ...shape('rect', 110, 120, 860, 1080, 'surface', { radius: 10, ...paperShadow }), rotation: -2 },
      ...Array.from({ length: 9 }, (_, i) => ({ ...shape('line', 170, 470 + i * 72, 740, 8, null, { strokeRole: 'accent', strokeWidth: 2 }), rotation: -2 })),
      deco('washi-pink', 420, 90, 240, 'accent', 2),
      { ...script('dear friends,', 170, 230, 740, { size: 80, align: 'left' }), rotation: -2 },
      { ...body('Write your announcement here. Holiday break, a new collection or a thank-you note — it reads like a little handwritten letter.', 170, 400, 740, { size: 40, align: 'left', lineHeight: 1.8, font: { family: 'Caveat Variable', role: 'accent' }, weight: 600, paint: { color: '#5b3a39', role: 'text' } }), rotation: -2 },
      { ...script('love, Yumori ♡', 520, 1060, 400, { size: 64, align: 'right' }), rotation: -2 },
      artwork('mascot', 120, 1060, 260, 187, 'Yumori mascot'),
    ]),
  },
  {
    id: 'journal-love-wall', name: 'Polaroid Thank-you Wall', category: 'Customer Love', collection: 'journal', formats: F,
    build: () => page(pattern('background', 'primary', 'grid', 54), [
      heading('Thank you for\nthe love!', 90, 80, 900, { size: 88, lineHeight: 1 }),
      ...polaroid(70, 340, 340, -7, 'Customer photo 1', 'main'),
      ...polaroid(380, 400, 340, 3, 'Customer photo 2', 'detail'),
      ...polaroid(690, 330, 330, 8, 'Customer photo 3', 'lifestyle'),
      deco('washi-pink', 150, 310, 160, 'accent', -12),
      deco('washi-lavender', 470, 370, 150, 'accent2', 4),
      deco('washi-pink', 780, 300, 150, 'accent', 10),
      script('tag @yumoriclay.id to be featured ♡', 90, 900, 900, { size: 58 }),
      deco('heart', 160, 1060, 100, 'accent', -10), deco('heart', 820, 1040, 80, 'accent', 14), deco('sparkle', 480, 1060, 70, 'highlight'),
      logo(480, 1170, 120),
    ]),
  },
]
