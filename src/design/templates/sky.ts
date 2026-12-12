import { artwork, body, border, deco, gradient, group, heading, logo, mask, page, photo, pill, script, shape, softShadow, solid, W, type TemplateDef } from './kit'

const F = ['feed-portrait', 'feed-square']

export const sky: TemplateDef[] = [
  {
    id: 'sky-daily-arch', name: 'Arch Window', category: 'Daily Product', collection: 'sky', formats: F,
    build: () => page(gradient('sky', 'background', 0), [
      shape('arch', 170, 110, 740, 860, 'surface', softShadow),
      photo(200, 140, 680, 800, mask('arch')),
      deco('cloud', -40, 820, 300, 'surface'),
      deco('cloud', 790, 700, 330, 'surface'),
      deco('sparkle', 120, 200, 70, 'highlight'),
      deco('sparkle', 900, 160, 50, 'surface'),
      deco('star', 940, 420, 60, 'highlight', 12),
      heading('Your Product Name', 90, 1010, 900, { size: 74, bind: 'product.name' }),
      body('A dreamy little clay piece for your everyday.', 140, 1105, 800, { size: 34, bind: 'product.shortDescription' }),
      heading('Rp 45.000', 390, 1195, 300, { size: 40, paint: { color: '#8a5654', role: 'deep' }, bg: pill('surface'), bind: 'product.price' }),
    ]),
  },
  {
    id: 'sky-new-landed', name: 'Just Landed', category: 'New Arrival', collection: 'sky', formats: F,
    build: () => page(solid('accent2'), [
      photo(0, 0, W, 900, mask('rect')),
      shape('cloud', -80, 760, 640, 300, 'accent2'),
      shape('cloud', 460, 790, 720, 300, 'accent2'),
      script('just landed', 90, 930, 600, { size: 84, align: 'left', paint: { color: '#8a5654', role: 'deep' } }),
      deco('sparkle', 520, 930, 60, 'surface'),
      heading('Your Product Name', 90, 1030, 900, { size: 76, align: 'left', bind: 'product.name' }),
      heading('Rp 45.000', 90, 1150, 300, { size: 40, align: 'left', paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary'), bind: 'product.price' }),
      logo(900, 1170, 120),
      deco('star', 880, 960, 80, 'highlight', -10),
    ]),
  },
  {
    id: 'sky-restock-cloud', name: 'Back on a Cloud', category: 'Restock', collection: 'sky', formats: F,
    build: () => page(gradient('sky', 'accent2', 20), [
      deco('sparkle', 110, 120, 80, 'surface'), deco('sparkle', 950, 260, 60, 'highlight'), deco('star', 160, 520, 60, 'highlight'),
      script("they're back!", 90, 110, 900, { size: 110, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 4 } }),
      shape('cloud', 70, 300, 940, 680, 'surface', softShadow),
      photo(240, 420, 600, 470, mask('rect', 60)),
      heading('Your Product Name', 90, 1020, 900, { size: 72, bind: 'product.name' }),
      heading('Restocked · limited quantity', 240, 1130, 600, { size: 34, paint: { color: '#8a5654', role: 'deep' }, bg: pill('highlight', 30, 14) }),
    ]),
  },
  {
    id: 'sky-best-stars', name: 'Five-Star Favourite', category: 'Best Seller', collection: 'sky', formats: F,
    build: () => page(gradient('accent2', 'background', 0), [
      script('most loved', 90, 80, 900, { size: 86 }),
      ...group(
        deco('star', 300, 190, 90, 'highlight'), deco('star', 395, 175, 100, 'highlight'), deco('star', 495, 165, 110, 'highlight'),
        deco('star', 605, 175, 100, 'highlight'), deco('star', 700, 190, 90, 'highlight'),
      ),
      photo(160, 320, 760, 700, { ...mask('arch'), ...border('surface', 20), ...softShadow }),
      deco('cloud', 700, 900, 320, 'surface'),
      heading('Your Product Name', 90, 1060, 900, { size: 74, bind: 'product.name' }),
      body('Best seller · loved by 100+ customers', 90, 1160, 900, { size: 32, paint: { color: '#7d5b59' } }),
      logo(60, 1190, 110),
    ]),
  },
  {
    id: 'sky-custom-idea', name: 'Idea → Clay', category: 'Custom Order', collection: 'sky', formats: F,
    build: () => page(solid('sky'), [
      heading('From your idea…', 90, 90, 900, { size: 78, align: 'left', paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 3 } }),
      photo(90, 240, 430, 560, { label: 'Sketch / reference', view: 'detail', ...mask('rect', 40), ...border('surface', 16), rotation: -4 }),
      photo(560, 330, 430, 560, { label: 'Finished piece', ...mask('rect', 40), ...border('surface', 16), rotation: 4 }),
      deco('sparkle', 480, 520, 120, 'highlight'),
      script('…to clay ♡', 420, 900, 600, { size: 90, align: 'right', paint: { color: '#8a5654', role: 'deep' } }),
      body('Send us a photo or drawing and we sculpt it into a one-of-a-kind charm.', 90, 1040, 900, { size: 36, align: 'left' }),
      heading('DM “CUSTOM” to start', 90, 1180, 520, { size: 38, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary', 36, 16) }),
      deco('cloud', 780, 1130, 260, 'surface'),
    ]),
  },
  {
    id: 'sky-bts-frosted', name: 'Frosted Studio Note', category: 'Behind the Scenes', collection: 'sky', formats: F,
    build: () => page(solid('background'), [
      photo(0, 0, W, 1350, { label: 'Studio photo', view: 'lifestyle' }),
      shape('rect', 70, 930, 940, 350, 'surface', { radius: 48, opacity: 0.92, ...softShadow }),
      script('behind the scenes', 120, 960, 600, { size: 66, align: 'left' }),
      heading('Shaping tiny dreams', 120, 1040, 840, { size: 66, align: 'left' }),
      body('Every piece starts as a little ball of clay ✦', 120, 1140, 840, { size: 34, align: 'left' }),
      deco('cloud', 820, 860, 220, 'surface'),
      deco('sparkle', 950, 960, 50, 'highlight'),
    ]),
  },
  {
    id: 'sky-announce-night', name: 'Starry Night News', category: 'Announcement', collection: 'sky', formats: F,
    build: () => page(gradient('accent2', 'sky', 0), [
      shape('ellipse', 700, 90, 260, 260, 'highlight', { shadow: { color: 'rgba(251,231,161,0.6)', blur: 80, x: 0, y: 0 } }),
      deco('sparkle', 120, 140, 70, 'highlight'), deco('sparkle', 420, 90, 40, 'surface'), deco('star', 260, 330, 50, 'highlight'),
      deco('sparkle', 920, 470, 50, 'surface'), deco('star', 110, 620, 40, 'surface'),
      script('psst… big news', 90, 430, 900, { size: 84, paint: { color: '#ab706d', role: 'primary' } }),
      heading('Pre-Order\nis Open!', 90, 540, 900, { size: 140, weight: 700, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 6 }, lineHeight: 0.98 }),
      body('Write the details here: dates, how to order and shipping.', 140, 880, 800, { size: 38, paint: { color: '#5b3a39', role: 'text' } }),
      deco('cloud', -60, 1080, 420, 'surface'),
      deco('cloud', 660, 1120, 460, 'surface'),
      artwork('mascot', 400, 1050, 280, 200, 'Yumori mascot'),
    ]),
  },
]
