import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'brand/*.webp', 'characters/*.webp'],
      workbox: {
        // The website catalog snapshot is only fetched on demand (Settings → Import), never precached.
        globIgnores: ['catalog/**', '**/mediabunny*', '**/src-*.js', '**/*cyrillic*', '**/*hebrew*', '**/*greek*', '**/*vietnamese*'],
        globPatterns: ['**/*.{js,css,html,webp,png,svg,woff2}'],
        // The video engine is not downloaded up front; it is cached the first time the video editor opens.
        runtimeCaching: [{ urlPattern: /\/assets\/.*\.js$/, handler: 'CacheFirst', options: { cacheName: 'yumori-lazy-js', expiration: { maxEntries: 30 } } }],
      },
      manifest: {
        name: 'YUMORI STUDIO',
        short_name: 'Yumori Studio',
        description: 'Your Little Creative Space — the creative workspace for YUMORI CLAY.',
        theme_color: '#fdf2ea',
        background_color: '#fdf2ea',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
