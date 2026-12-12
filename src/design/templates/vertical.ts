import { artwork, body, border, deco, gradient, group, heading, logo, mask, page, pattern, photo, pill, script, shape, softShadow, solid, VH, W, type TemplateDef } from './kit'

/**
 * Templates drawn for 1080×1920.
 * Stories: keep text between y≈260 and y≈1560 (Instagram's top bar and reply bar).
 * Reel covers: keep the title inside the centre 3:4 (y 240–1680) and above the
 * caption area (y < 1500), clear of the right-hand buttons.
 */
const S = ['story', 'reel-cover']
const R = ['reel-cover', 'story']
const sticker = { shadow: { color: 'rgba(91,58,57,0.25)', blur: 0, x: 6, y: 8 } }
const paperShadow = { shadow: { color: 'rgba(91,58,57,0.18)', blur: 24, x: 4, y: 12 } }

export const stories: TemplateDef[] = [
  {
    id: 'story-sweet-daily', name: 'Ribbon Spotlight Story', category: 'Daily Product', collection: 'sweet', formats: S,
    build: () => page(pattern('background', 'accent', 'dots', 64), [
      shape('scallop', 110, 300, 860, 860, 'surface', softShadow),
      photo(170, 360, 740, 740, mask('scallop')),
      deco('ribbon', 400, 250, 280, 'accent'),
      deco('flower', 90, 1060, 140, 'accent', -12),
      deco('flower', 880, 420, 100, 'highlight', 14),
      script('today’s little treasure', 90, 1210, 900, { size: 76 }),
      heading('Your Product Name', 90, 1300, 900, { size: 84, bind: 'product.name' }),
      heading('Rp 45.000', 365, 1440, 350, { size: 46, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary'), bind: 'product.price' }),
      logo(470, 1640, 140),
    ]),
  },
  {
    id: 'story-sweet-promo', name: 'Sale Sticker Story', category: 'Promotion', collection: 'sweet', formats: S,
    build: () => page(pattern('accent', 'surface', 'stripes', 90), [
      shape('rect', 80, 270, 920, 1290, 'surface', { radius: 80, ...softShadow }),
      script('sweet deal!', 140, 330, 600, { size: 96, align: 'left', rotation: -6 }),
      ...group(
        shape('scallop', 700, 240, 320, 320, 'primary', { rotation: 10, ...sticker }),
        heading('20%\nOFF', 730, 315, 260, { size: 84, weight: 700, paint: { color: '#fffaf6', role: 'surface' }, lineHeight: 0.92, rotation: 10 }),
      ),
      photo(150, 560, 780, 620, { ...mask('rect', 50) }),
      heading('Your Product Name', 140, 1220, 800, { size: 70, bind: 'product.name' }),
      heading('use code YUMORI', 290, 1340, 500, { size: 40, paint: { color: '#8a5654', role: 'deep' }, bg: pill('highlight', 36, 16) }),
      body('Valid until 31 Dec · while stock lasts', 140, 1450, 800, { size: 32, paint: { color: '#7d5b59' } }),
      deco('heart', 880, 1180, 100, 'accent', 12),
    ]),
  },
  {
    id: 'story-sky-new', name: 'Cloud Drop Story', category: 'New Arrival', collection: 'sky', formats: S,
    build: () => page(gradient('sky', 'accent2', 0), [
      deco('sparkle', 120, 300, 80, 'surface'), deco('star', 900, 330, 70, 'highlight', 12), deco('sparkle', 960, 760, 50, 'highlight'),
      script('just landed ✦', 90, 290, 900, { size: 92, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 4 } }),
      shape('arch', 150, 430, 780, 900, 'surface', softShadow),
      photo(180, 460, 720, 840, mask('arch')),
      deco('cloud', -60, 1110, 380, 'surface'),
      deco('cloud', 700, 1150, 420, 'surface'),
      heading('Your Product Name', 90, 1420, 900, { size: 80, bind: 'product.name' }),
      body('New in the shop — tap the link to see more', 140, 1530, 800, { size: 34 }),
    ]),
  },
  {
    id: 'story-sky-announce', name: 'Night Sky Notice', category: 'Announcement', collection: 'sky', formats: S,
    build: () => page(gradient('accent2', 'sky', 0), [
      shape('ellipse', 680, 280, 280, 280, 'highlight', { shadow: { color: 'rgba(251,231,161,0.6)', blur: 90, x: 0, y: 0 } }),
      deco('sparkle', 130, 330, 80, 'highlight'), deco('star', 330, 520, 50, 'surface'), deco('sparkle', 920, 700, 60, 'surface'), deco('star', 150, 860, 46, 'highlight'),
      script('a little note', 90, 620, 900, { size: 92, paint: { color: '#ab706d', role: 'primary' } }),
      heading('Shop Update', 90, 740, 900, { size: 150, weight: 700, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 6 } }),
      shape('rect', 120, 960, 840, 380, 'surface', { radius: 50, opacity: 0.92, ...softShadow }),
      body('Write your news here — a new collection, holiday hours or an event. Keep it short and sweet.', 170, 1010, 740, { size: 40, paint: { color: '#5b3a39', role: 'text' } }),
      heading('SAT · 20 DEC', 340, 1230, 400, { size: 40, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary', 34, 14) }),
      artwork('mascot', 380, 1420, 320, 230, 'Yumori mascot'),
    ]),
  },
  {
    id: 'story-journal-bts', name: 'Desk Diary Story', category: 'Behind the Scenes', collection: 'journal', formats: S,
    build: () => page(pattern('background', 'primary', 'grid', 60), [
      script('from my clay desk…', 90, 280, 900, { size: 86, paint: { color: '#5b3a39', role: 'text' } }),
      ...group(
        { ...shape('rect', 130, 430, 560, 660, 'surface', { radius: 6, ...paperShadow }), rotation: -5 },
        { ...photo(160, 460, 500, 500, { label: 'Work in progress', view: 'detail' }), rotation: -5 },
      ),
      ...group(
        { ...shape('rect', 440, 820, 520, 620, 'surface', { radius: 6, ...paperShadow }), rotation: 6 },
        { ...photo(468, 848, 464, 464, { label: 'Finished piece' }), rotation: 6 },
      ),
      deco('washi-pink', 300, 400, 260, 'accent', -8),
      deco('washi-lavender', 620, 790, 220, 'accent2', 10),
      body('shaping · baking · painting · glazing', 90, 1490, 900, { size: 36, paint: { color: '#7d5b59' } }),
      deco('sparkle', 900, 300, 60, 'accent'),
    ]),
  },
  {
    id: 'story-journal-love', name: 'Review Note Story', category: 'Customer Love', collection: 'journal', formats: S,
    build: () => page(solid('accent2'), [
      shape('rect', 110, 300, 860, 1220, 'surface', { radius: 12, rotation: -2, ...paperShadow }),
      deco('washi-pink', 400, 260, 280, 'accent', 3),
      script('love notes ♡', 170, 380, 740, { size: 88, rotation: -2 }),
      ...group(deco('star', 330, 510, 70, 'highlight'), deco('star', 410, 510, 70, 'highlight'), deco('star', 490, 510, 70, 'highlight'), deco('star', 570, 510, 70, 'highlight'), deco('star', 650, 510, 70, 'highlight')),
      body('“Paste the kind words here. It arrived so safely and it’s even cuter in person!”', 180, 620, 720, { size: 44, italic: true, rotation: -2, paint: { color: '#5b3a39', role: 'text' } }),
      script('— @happy.customer', 300, 900, 600, { size: 56, align: 'right', rotation: -2 }),
      photo(300, 1030, 480, 400, { ...mask('rect', 30), label: 'Customer photo', view: 'lifestyle', rotation: -2 }),
      { ...artwork('char-strawberry', 780, 1380, 220, 220, 'Yumori in Strawberry'), mask: 'rect' as const, radius: 40 },
    ]),
  },
  {
    id: 'story-wonder-restock', name: 'Restock Countdown Story', category: 'Restock', collection: 'wonderland', formats: S,
    build: () => page(pattern('highlight', 'surface', 'stripes', 80), [
      heading('BACK IN\nSTOCK!', 90, 280, 900, { size: 150, weight: 700, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 7 }, lineHeight: 0.95 }),
      shape('blob', 140, 600, 800, 740, 'surface', sticker),
      photo(190, 650, 700, 640, mask('blob')),
      deco('mushroom', 60, 1220, 200, 'accent', -8),
      deco('mushroom', 860, 1230, 160, 'accent2', 10),
      heading('Your Product Name', 90, 1390, 900, { size: 74, bind: 'product.name' }),
      heading('only a few left!', 340, 1495, 400, { size: 36, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary', 30, 12) }),
    ]),
  },
  {
    id: 'story-wonder-custom', name: 'Ask Me Anything Order', category: 'Custom Order', collection: 'wonderland', formats: S,
    build: () => page(pattern('fresh', 'surface', 'gingham', 70), [
      shape('rect', 90, 280, 900, 1280, 'surface', { radius: 70, ...sticker }),
      script('custom orders', 140, 330, 800, { size: 88 }),
      heading('OPEN!', 140, 420, 800, { size: 150, weight: 700, paint: { color: '#ab706d', role: 'primary' } }),
      photo(190, 630, 700, 560, mask('rect', 50)),
      ...group(
        shape('star', 760, 560, 230, 230, 'highlight', { strokeRole: 'primary', strokeWidth: 6, rotation: 14, ...sticker }),
        heading('DM\nme!', 800, 625, 150, { size: 50, weight: 700, rotation: 14, lineHeight: 0.95 }),
      ),
      body('Send your idea — a pet, a snack, your favourite character — and I’ll sculpt it in clay.', 150, 1230, 780, { size: 36 }),
      heading('reply “CUSTOM” ♡', 290, 1420, 500, { size: 40, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary', 34, 14) }),
    ]),
  },
]

export const reelCovers: TemplateDef[] = [
  {
    id: 'reel-sweet-process', name: 'Making Of · Blush', category: 'Behind the Scenes', collection: 'sweet', formats: R,
    build: () => page(solid('accent'), [
      photo(0, 0, W, VH, { label: 'Video still', view: 'lifestyle' }),
      shape('rect', 0, 0, W, VH, 'accent', { opacity: 0.18 }),
      shape('rect', 110, 560, 860, 640, 'surface', { radius: 60, opacity: 0.94, ...softShadow }),
      deco('ribbon', 400, 500, 280, 'accent'),
      script('watch me make', 150, 660, 780, { size: 90 }),
      heading('Your Product Name', 150, 790, 780, { size: 110, bind: 'product.name', lineHeight: 1 }),
      heading('▶ process video', 340, 1060, 400, { size: 40, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary', 34, 14) }),
    ]),
  },
  {
    id: 'reel-sweet-unbox', name: 'Pack an Order With Me', category: 'Behind the Scenes', collection: 'sweet', formats: R,
    build: () => page(pattern('background', 'accent', 'dots', 70), [
      heading('pack an\norder\nwith me', 80, 330, 880, { size: 150, weight: 700, paint: { color: '#ab706d', role: 'primary' }, lineHeight: 0.92 }),
      { ...photo(260, 900, 560, 560, { ...mask('circle'), ...border('surface', 24), label: 'Package photo', view: 'packaging' }), shadow: softShadow.shadow },
      deco('heart', 140, 880, 120, 'accent', -12),
      deco('flower', 820, 1300, 130, 'highlight', 10),
      deco('sparkle', 860, 860, 70, 'accent'),
      logo(470, 1520, 140),
    ]),
  },
  {
    id: 'reel-sky-dreamy', name: 'Dreamy Reveal', category: 'New Arrival', collection: 'sky', formats: R,
    build: () => page(gradient('accent2', 'sky', 0), [
      deco('sparkle', 140, 330, 90, 'surface'), deco('star', 880, 360, 70, 'highlight'), deco('sparkle', 920, 1220, 60, 'surface'),
      shape('cloud', 60, 420, 960, 720, 'surface', softShadow),
      photo(250, 560, 580, 500, mask('rect', 60)),
      script('new & dreamy', 70, 1170, 880, { size: 96, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 4 } }),
      heading('Your Product Name', 70, 1290, 880, { size: 90, bind: 'product.name' }),
    ]),
  },
  {
    id: 'reel-journal-tips', name: 'Clay Tips Notebook', category: 'Product Details', collection: 'journal', formats: R,
    build: () => page(pattern('surface', 'accent2', 'grid', 60), [
      shape('rect', 120, 380, 860, 1060, 'background', { radius: 18, rotation: 2, ...paperShadow }),
      deco('washi-lavender', 420, 340, 260, 'accent2', -4),
      script('3 things to know', 170, 470, 760, { size: 92, rotation: 2 }),
      heading('About Your\nClay Charm', 170, 590, 760, { size: 110, rotation: 2, lineHeight: 0.98 }),
      photo(300, 900, 480, 420, { ...mask('rect', 24), rotation: 2 }),
      deco('sparkle', 840, 880, 80, 'accent'),
    ]),
  },
  {
    id: 'reel-wonder-fun', name: 'Tiny World Title', category: 'Daily Product', collection: 'wonderland', formats: R,
    build: () => page(solid('fresh'), [
      shape('rect', 0, 1180, W, 740, 'highlight'),
      shape('blob', 160, 380, 760, 760, 'surface', sticker),
      photo(210, 430, 660, 660, mask('blob')),
      deco('mushroom', 80, 1020, 210, 'accent', -8),
      deco('mushroom', 830, 1040, 170, 'accent2', 10),
      deco('leaf', 860, 340, 120, 'fresh', 20),
      heading('Your Product Name', 70, 1240, 880, { size: 96, bind: 'product.name' }),
      script('a tiny clay world', 70, 1370, 880, { size: 72 }),
    ]),
  },
  {
    id: 'reel-wonder-timelapse', name: 'Timelapse Sticker', category: 'Custom Order', collection: 'wonderland', formats: R,
    build: () => page(pattern('accent2', 'surface', 'gingham', 70), [
      photo(140, 380, 800, 800, { ...mask('rect', 70), ...border('surface', 26), label: 'Video still', view: 'detail' }),
      ...group(
        shape('star', 690, 290, 280, 280, 'highlight', { strokeRole: 'primary', strokeWidth: 6, rotation: 12, ...sticker }),
        heading('time\nlapse', 735, 368, 190, { size: 60, weight: 700, rotation: 12, lineHeight: 0.95 }),
      ),
      heading('From Sketch\nto Clay', 70, 1230, 880, { size: 110, weight: 700, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 6 }, lineHeight: 0.98 }),
    ]),
  },
]
