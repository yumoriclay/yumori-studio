# YUMORI STUDIO — Your Little Creative Space.

The creative workspace for **YUMORI CLAY**: products, brand assets and (in later phases) Instagram
designs, videos, captions, planning and analytics. A standalone app, separate from the
YUMORI CLAY website, YUMORI PLAYGROUND and YUMORI BIZ.

**Everything stays on your device.** No account, no paid services, works offline once opened.

## Tech

React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (the same stack as the website), Dexie
(IndexedDB, as in YUMORI BIZ), React Router, Lucide icons, `vite-plugin-pwa`.
Brand tokens, fonts (Fredoka, Nunito, Caveat), logo, mascot, characters and decorations are
copied from the website so both apps share one identity.

## Phase status

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation, navigation, Home dashboard, Product Library, Brand Assets, storage, backup | **Done** |
| 2 | Template gallery, template designer, full creative editor, PNG/JPG export | Next |
| 3 | Carousel, Story, Reel cover, Resize Design, template duplication | Planned |
| 4 | Video Studio (lazy-loaded), MP4 export | Planned |
| 5 | Caption Studio, Content Planner, Draft Gallery, campaigns | Planned |
| 6 | Analytics, optional Instagram integration, final optimisation | Planned |

Menu sections appear only when they work (`src/app/nav.ts` → `ready`), so there are no placeholder pages.

## What works now (Phase 1)

- **Home**: greeting, quick actions, live stats from stored data (active/low-stock/archived
  products, brand assets), recently added products, and content ideas derived from your actual
  products (new arrivals, low stock, sold out, multi-photo products, missing lifestyle shots) plus a
  daily evergreen idea.
- **Product Library**: add / edit / duplicate / archive / delete (with confirmation), search,
  category + status + low-stock filters, 6 sort orders, custom categories (add, rename, reorder,
  delete), multiple photos per product tagged as main / detail / close-up / packaging / lifestyle.
- **Brand Assets**: 23 original assets pre-loaded (logos, wordmark, mascot, 5 Yumori Family
  characters, hand-drawn stickers, washi tapes, label), upload, folders, search, favorites, preview,
  edit details, download original, delete. Brand styles with palette, heading/body/accent fonts
  (including uploaded fonts), logo and watermark; multiple styles with one active.
- **Settings**: name, currency, low-stock threshold; storage usage + "protect my storage";
  **backup** (one ZIP with all data and original files) and **restore** (all-or-nothing);
  one-click import of the 23 products from the website; restore deleted built-in artwork; erase all.

## Data safety rules (enforced in code)

- Uploaded files are stored **byte-for-byte**; a separate small WebP preview is used for grids.
- A file is deleted only when nothing references it (`releaseMedia` in `src/lib/media.ts`).
  Duplicated products share photos instead of copying them.
- The IndexedDB schema is versioned (`src/db/db.ts`); backups carry a format number.
- Brand styles are snapshotted into designs (Phase 2) so editing a style never alters saved work.

## Run it

```
npm install
npm run dev      # http://localhost:5173
npm test         # data-layer tests (zip, backup round-trip, media safety, ideas)
npm run build    # output in dist/ — host on any static host (Vercel/Netlify), SPA fallback needed
```

## Project map

| Where | What |
|---|---|
| `src/app/` | App shell, routes, navigation registry |
| `src/db/` | Data types and IndexedDB schema |
| `src/lib/` | Media storage, backup/restore, ZIP, seeding, catalog import, ideas |
| `src/brand/decor.ts` | Hand-drawn decorations (shared with the website's style) |
| `src/pages/` | One file per section |
| `public/brand`, `public/characters` | Original YUMORI CLAY artwork |
| `public/catalog/` | Website catalog snapshot (only fetched when you click Import) |
