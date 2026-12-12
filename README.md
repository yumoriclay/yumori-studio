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
| 2 | Template gallery, template designer, full creative editor, PNG/JPG export | **Done** |
| 3 | Carousel, Story, Reel cover, Resize Design, template duplication | Next (single-page Story/Reel cover, resize and template duplication already work) |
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

## What works now (Phase 2 — Design Studio)

- **Template gallery** (`/studio`): 31 original templates in 4 collections (Sweet Whimsy, Dreamy Sky,
  Little Journal, Tiny Wonderland) covering all 10 categories, each with its own composition. Search,
  category / collection / format filters, favorites, "most used", preview at any format, duplicate
  to *My templates*. Previews are rendered live with your active brand style.
- **Quick design**: template → product (auto-fills name, price, descriptions, photos) → photo
  placement (Auto Fit / Auto Crop / Manual zoom + pan + rotate) → text → preview (incl. profile-grid
  crop) → export. Long product names shrink to fit the space the template gives them.
- **Full editor**: one canvas renderer for editing, thumbnails and export (what you see is what you
  export). Text (font, size, weight, italic, uppercase, color, alignment, line/letter spacing, label
  pill, outline), photos with frame shapes, borders, crop mode; stickers & doodles (recolourable),
  shapes, photo frames, brand artwork, backgrounds (color / gradient / pattern / photo with tint);
  move, resize, rotate with snapping guides, multi-select, marquee, opacity, shadow, layer order,
  align, duplicate, delete, lock (logos are locked brand elements), hide, group/ungroup, copy/paste,
  layers panel, undo/redo (100 steps), zoom, keyboard shortcuts, drag-and-drop photos.
- **Saving**: auto-save ~1 s after each change with a visible indicator; Ctrl+S keeps a named
  version; version history (last 30) with restore; duplicate design; save as my template.
- **Formats**: feed 4:5, 1:1, landscape, Story and Reel cover (with safe-area guides) and custom sizes
  (100–4096 px). **Resize design** scales and places elements inside the new format's safe area,
  in place (undoable) or as a copy.
- **Export**: PNG (optional transparent background) or JPG (quality slider), 0.5× / 1× / 2×, never
  above 4096 px and never silently downscaled; optional brand watermark; warnings for empty photo
  frames and low-resolution photos; export history per design.
- **My designs**: All / Drafts / Ready to publish / Published / Favorites / Archived, search, rename,
  duplicate, status, archive, delete (photos still used elsewhere are kept).
- **Brand-aware**: templates use colour *roles*; Brand Assets → Colors lets you choose which colour
  plays each role. Existing designs change only when you press "Apply current brand style".
- **Product safety**: product details are copied into the design. Editing the design never touches
  the Product Library; if the product later changes, the editor shows what changed and only updates
  the design when you press "Update design text".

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
npm test         # data + design tests (zip, backup, media safety, resize, product fill, brand)
npm run build    # output in dist/ — host on any static host (Vercel/Netlify), SPA fallback needed
```

## Project map

| Where | What |
|---|---|
| `src/app/` | App shell, routes, navigation registry |
| `src/db/` | Data types and IndexedDB schema |
| `src/lib/` | Media storage, backup/restore, ZIP, seeding, catalog import, ideas |
| `src/brand/decor.ts` | Hand-drawn decorations (shared with the website's style) |
| `src/design/` | Design model, formats, brand roles, Canvas2D renderer, templates, editor |
| `src/pages/` | One file per section (`DesignEditor` is the full-screen editor) |
| `dev/templates.html` | Dev-only page rendering every template (`npm run dev`, then open it) |
| `public/brand`, `public/characters` | Original YUMORI CLAY artwork |
| `public/catalog/` | Website catalog snapshot (only fetched when you click Import) |
