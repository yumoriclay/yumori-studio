import { artwork, body, border, deco, group, heading, logo, mask, page, pattern, photo, pill, script, shape, solid, W, type TemplateDef } from './kit'

const F = ['feed-portrait', 'feed-square']
const sticker = { shadow: { color: 'rgba(91,58,57,0.25)', blur: 0, x: 6, y: 8 } }

export const wonderland: TemplateDef[] = [
  {
    id: 'wonder-daily-blob', name: 'Mushroom Meadow', category: 'Daily Product', collection: 'wonderland', formats: F,
    build: () => page(solid('fresh'), [
      shape('rect', 0, 1020, W, 330, 'highlight'),
      shape('blob', 120, 110, 840, 840, 'surface', sticker),
      photo(170, 160, 740, 740, mask('blob')),
      deco('mushroom', 40, 880, 200, 'accent', -8),
      deco('mushroom', 870, 900, 150, 'accent2', 10),
      deco('leaf', 900, 120, 110, 'fresh', 20),
      heading('Your Product Name', 90, 1060, 900, { size: 74, bind: 'product.name' }),
      heading('Rp 45.000', 390, 1170, 300, { size: 40, paint: { color: '#fffaf6', role: 'surface' }, bg: pill('primary'), bind: 'product.price' }),
      logo(930, 1200, 110),
    ]),
  },
  {
    id: 'wonder-new-badge', name: 'Sticker Badge Drop', category: 'New Arrival', collection: 'wonderland', formats: F,
    build: () => page(pattern('fresh', 'surface', 'gingham', 60), [
      shape('rect', 80, 80, 920, 1190, 'surface', { radius: 70, ...sticker }),
      photo(130, 130, 820, 760, mask('rect', 50)),
      ...group(
        shape('star', 690, 60, 330, 330, 'highlight', { strokeRole: 'primary', strokeWidth: 6, rotation: 14, ...sticker }),
        heading('NEW!', 745, 190, 220, { size: 70, weight: 700, rotation: 14 }),
      ),
      heading('Your Product Name', 130, 930, 820, { size: 70, bind: 'product.name' }),
      body('A tiny clay friend, handmade with love.', 160, 1030, 760, { size: 32, bind: 'product.shortDescription' }),
      artwork('mascot', 400, 1110, 280, 201, 'Yumori mascot'),
    ]),
  },
  {
    id: 'wonder-restock-stripes', name: 'Butter Stripes Restock', category: 'Restock', collection: 'wonderland', formats: F,
    build: () => page(pattern('surface', 'highlight', 'stripes', 70), [
      heading('RESTOCKED', 60, 80, 960, { size: 150, weight: 700, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 8 }, letterSpacing: 4 }),
      photo(190, 300, 700, 700, { ...mask('circle'), ...border('primary', 14), ...sticker }),
      deco('heart', 120, 330, 130, 'accent', -14), deco('heart', 860, 760, 110, 'accent', 16), deco('star', 880, 300, 100, 'highlight', 10),
      heading('Your Product Name', 90, 1060, 900, { size: 70, bind: 'product.name' }),
      heading('Only a few left!', 360, 1170, 360, { size: 36, paint: { color: '#8a5654', role: 'deep' }, bg: pill('accent', 30, 14) }),
    ]),
  },
  {
    id: 'wonder-details-duo', name: 'Close-up Duo', category: 'Product Details', collection: 'wonderland', formats: F,
    build: () => page(solid('highlight'), [
      shape('blob', 560, -120, 640, 600, 'fresh'),
      photo(70, 120, 600, 600, { ...mask('circle'), ...border('surface', 18), ...sticker }),
      photo(540, 470, 470, 470, { label: 'Close-up photo', view: 'closeup', ...mask('circle'), ...border('surface', 18), ...sticker }),
      script('tiny details', 90, 800, 500, { size: 80, align: 'left', rotation: -5 }),
      heading('Your Product Name', 90, 1000, 900, { size: 64, align: 'left', bind: 'product.name' }),
      body('Sculpted, painted and glazed by hand. Look closely for the little brush strokes!', 90, 1090, 900, { size: 32, align: 'left', bind: 'product.description' }),
      deco('mushroom', 880, 1150, 130, 'accent', 8),
    ]),
  },
  {
    id: 'wonder-bts-grid', name: 'Process 2×2', category: 'Behind the Scenes', collection: 'wonderland', formats: F,
    build: () => page(solid('fresh'), [
      heading('From clay to cutie', 60, 60, 960, { size: 76 }),
      ...[0, 1, 2, 3].flatMap((i) => {
        const x = 70 + (i % 2) * 480, y = 200 + Math.floor(i / 2) * 520
        return [
          photo(x, y, 460, 460, { label: `Step ${i + 1}`, view: i, ...mask('rect', 40), ...border('surface', 12) }),
          shape('ellipse', x + 360, y + 360, 90, 90, 'highlight', { strokeRole: 'primary', strokeWidth: 4, ...sticker }),
          heading(String(i + 1), x + 360, y + 375, 90, { size: 48 }),
        ]
      }),
      body('shape · bake · paint · glaze', 90, 1250, 900, { size: 34, weight: 800, paint: { color: '#8a5654', role: 'deep' }, letterSpacing: 2 }),
    ]),
  },
  {
    id: 'wonder-promo-bundle', name: 'Bundle Trio', category: 'Promotion', collection: 'wonderland', formats: F,
    build: () => page(pattern('highlight', 'surface', 'dots', 56), [
      script('pick any 3', 90, 80, 900, { size: 84 }),
      heading('Bundle Deal', 90, 170, 900, { size: 120 }),
      photo(60, 420, 320, 320, { label: 'Product 1', view: 0, ...mask('circle'), ...border('surface', 14), ...sticker }),
      photo(380, 470, 320, 320, { label: 'Product 2', view: 1, ...mask('circle'), ...border('surface', 14), ...sticker }),
      photo(700, 420, 320, 320, { label: 'Product 3', view: 2, ...mask('circle'), ...border('surface', 14), ...sticker }),
      ...group(
        shape('scallop', 380, 850, 320, 320, 'accent', { strokeRole: 'primary', strokeWidth: 5, rotation: -6 }),
        heading('Rp 120K', 400, 960, 280, { size: 64, weight: 700, rotation: -6 }),
      ),
      body('save more when you mix & match', 90, 1220, 900, { size: 34 }),
      deco('mushroom', 80, 860, 150, 'accent', -10),
      deco('mushroom', 860, 880, 130, 'accent2', 10),
    ]),
  },
  {
    id: 'wonder-love-heart', name: 'Heart Frame Thanks', category: 'Customer Love', collection: 'wonderland', formats: F,
    build: () => page(solid('accent'), [
      shape('heart', 130, 90, 820, 760, 'surface', sticker),
      photo(180, 140, 720, 660, { label: 'Customer photo', ...mask('heart') }),
      heading('Happy customer!', 90, 900, 900, { size: 84, paint: { color: '#fffaf6', role: 'surface' }, stroke: { paint: { color: '#8a5654', role: 'deep' }, width: 5 } }),
      body('“Write the review here. A short quote works best!”', 140, 1020, 800, { size: 38, italic: true, paint: { color: '#8a5654', role: 'deep' } }),
      deco('sparkle', 90, 120, 90, 'highlight'), deco('sparkle', 950, 700, 70, 'surface'),
      logo(480, 1170, 120),
    ]),
  },
]
