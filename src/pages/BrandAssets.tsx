import { useSearchParams } from 'react-router-dom'
import { AssetLibrary } from '../components/assets/AssetLibrary'
import { BrandStyles } from '../components/assets/BrandStyles'
import { PageHeader } from '../components/ui'

const TABS = [
  { id: 'library', label: 'Asset Library' },
  { id: 'styles', label: 'Colors, Fonts & Logo' },
] as const

export default function BrandAssets() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'styles' ? 'styles' : 'library'
  return (
    <>
      <PageHeader eyebrow="Brand Assets" title="Your brand treasure box" decor="ribbon"
        subtitle="Logos, mascot artwork, stickers, frames, colors and fonts — all original YUMORI CLAY, ready to reuse." />
      <div role="tablist" aria-label="Brand asset sections" className="mb-5 inline-flex rounded-full bg-paper p-1 shadow-soft ring-1 ring-cocoa/10">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setParams(t.id === 'library' ? {} : { tab: t.id }, { replace: true })}
            className={`rounded-full px-4 py-2 font-display text-[0.9rem] transition ${tab === t.id ? 'bg-cocoa text-white shadow-stamp' : 'text-cocoa-deep hover:bg-petal/70'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'library' ? <AssetLibrary /> : <BrandStyles />}
    </>
  )
}
