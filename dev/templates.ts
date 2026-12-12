/**
 * Dev-only visual check: renders every built-in template, filled with sample
 * product photos, at the given ?format=. Open /dev/templates.html with `npm run dev`.
 */
import '@fontsource-variable/fredoka'
import '@fontsource-variable/nunito'
import '@fontsource-variable/caveat'
import { addImage } from '../src/lib/media'
import { seedIfNeeded } from '../src/lib/seed'
import { emptyProduct } from '../src/lib/products'
import { activeBrandStyle, fillFromProduct, pagesFromTemplate, productValues } from '../src/design/store'
import { renderToCanvas } from '../src/design/render'
import { TEMPLATES } from '../src/design/templates'

const format = new URLSearchParams(location.search).get('format') ?? 'feed-portrait'
const fill = new URLSearchParams(location.search).get('fill') !== '0'
const only = new URLSearchParams(location.search).get('only') ?? ''
;(async () => {
  await seedIfNeeded()
  const style = await activeBrandStyle()
  const photos = []
  for (const f of ['Bee1.jpeg', 'Onigiri1.jpeg', 'Duck1.jpeg', 'Apple1.jpeg']) {
    const b = await (await fetch(`/catalog/products/${f}`)).blob()
    photos.push(await addImage(new File([b], f, { type: 'image/jpeg' })))
  }
  const product = { ...emptyProduct(), name: 'Bumble Bee Charm', price: 35000, shortDescription: 'A fuzzy little bee to brighten your bag.', material: 'Polymer clay, UV resin', size: 'approx. 4 × 4 cm', color: 'Yellow & black',
    photos: [{ mediaId: photos[0], view: 'main' as const }, { mediaId: photos[1], view: 'detail' as const }, { mediaId: photos[2], view: 'closeup' as const }, { mediaId: photos[3], view: 'lifestyle' as const }] }
  const values = await productValues(product, 'IDR')
  const grid = document.getElementById('grid')!
  for (const t of TEMPLATES.filter((x) => x.id.startsWith(only))) {
    const f = format === 'native' ? t.formats[0] : format
    let { pages, width, height } = await pagesFromTemplate(t, f, style)
    if (fill) pages = fillFromProduct(pages, product, values).pages
    for (const [i, pg] of pages.entries()) {
      const c = await renderToCanvas(pg, width, height, { placeholders: true, maxSide: 540 })
      const fig = document.createElement('figure')
      fig.innerHTML = `<img src="${c.toDataURL('image/jpeg', 0.85)}"><figcaption>${t.collection} · ${t.category} · ${t.name}${pages.length > 1 ? ` · ${i + 1}/${pages.length}` : ''}</figcaption>`
      grid.appendChild(fig)
    }
  }
  document.body.dataset.done = '1'
})().catch((e) => { document.body.dataset.error = String(e); console.error(e) })
