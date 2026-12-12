import { lazy, Suspense, useEffect, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { FeedbackProvider } from '../components/feedback'
import { Button, Decor } from '../components/ui'
import { useCustomFonts } from '../hooks/useCustomFonts'
import { seedIfNeeded } from '../lib/seed'
import { AppShell } from './AppShell'
import { AuthGate } from '../auth/AuthGate'
import { useReminders } from '../content/useReminders'
import Home from '../pages/Home'

// Sections load on demand so the dashboard stays light.
const Products = lazy(() => import('../pages/Products'))
const BrandAssets = lazy(() => import('../pages/BrandAssets'))
const Settings = lazy(() => import('../pages/Settings'))
const DesignStudio = lazy(() => import('../pages/DesignStudio'))
const DesignEditor = lazy(() => import('../pages/DesignEditor'))
const VideoEditor = lazy(() => import('../pages/VideoEditor'))
const Planner = lazy(() => import('../pages/Planner'))
const Captions = lazy(() => import('../pages/Captions'))
const Analytics = lazy(() => import('../pages/Analytics'))

/** Plan reminders work on every screen, editors included. */
function Reminders() {
  useReminders()
  return null
}

function Loading() {
  return (
    <div className="grid min-h-[50dvh] place-items-center" role="status">
      <div className="flex flex-col items-center gap-2 text-cocoa">
        <Decor id="mushroom" className="size-12 animate-bounce motion-reduce:animate-none" />
        <span className="font-hand text-xl">Opening your little studio…</span>
      </div>
    </div>
  )
}

export default function App() {
  const [boot, setBoot] = useState<'loading' | 'ready' | Error>('loading')
  useCustomFonts()
  useEffect(() => {
    seedIfNeeded().then(() => setBoot('ready'), (e) => setBoot(e instanceof Error ? e : new Error(String(e))))
  }, [])

  if (boot === 'loading') return <Loading />
  if (boot instanceof Error) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <img src="/brand/mascot.webp" alt="" className="mx-auto h-20" />
        <h1 className="mt-4 text-xl font-semibold">The studio couldn't open its storage</h1>
        <p className="mt-2 text-ink-soft">
          YUMORI STUDIO keeps your work in this browser's storage (IndexedDB). Private/incognito windows or
          blocked site data can prevent this. Details: {boot.message}
        </p>
        <Button className="mt-5" onClick={() => location.reload()}>Try again</Button>
      </div>
    )
  }
  return (
    <AuthGate>
    <FeedbackProvider>
      <Reminders />
      <Suspense fallback={<Loading />}>
        <Routes>
          {/* The editor is full-screen, outside the app frame. */}
          <Route path="/studio/d/:id" element={<DesignEditor />} />
          <Route path="/video/:id" element={<VideoEditor />} />
          <Route path="*" element={
            <AppShell>
              <Suspense fallback={<Loading />}>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/studio" element={<DesignStudio />} />
                  <Route path="/planner" element={<Planner />} />
                  <Route path="/captions" element={<Captions />} />
                  <Route path="/analytics" element={<Analytics />} />
                  <Route path="/products" element={<Products />} />
                  <Route path="/assets" element={<BrandAssets />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="*" element={<Home />} />
                </Routes>
              </Suspense>
            </AppShell>
          } />
        </Routes>
      </Suspense>
    </FeedbackProvider>
    </AuthGate>
  )
}
