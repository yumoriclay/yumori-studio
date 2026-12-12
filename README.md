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
| 3 | Carousel, Story, Reel cover, Resize Design, template duplication | **Done** |
| 4 | Video Studio (lazy-loaded), MP4 export | **Done** |
| 5 | Caption Studio, Content Planner, Draft Gallery, campaigns | **Done** |
| 6 | Analytics, optional Instagram integration layer, backup improvements, final testing | **Done** |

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

- **Template gallery** (`/studio`): 31 original feed templates (51 in total after Phase 3) in 4 collections (Sweet Whimsy, Dreamy Sky,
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

## What works now (Phase 3 — Carousels, Stories, Reel covers)

- **51 templates**: the 31 feed templates plus 6 multi-slide carousels (4–5 slides each), 8 Story
  templates and 6 Reel cover templates, all authored at 1080×1920 with text kept clear of
  Instagram's buttons (checked by a test). The gallery lists templates made for the chosen format
  first (with a "Made for Stories / Reel covers" section), marks the others "Resized", and has a
  *Carousels* filter with slide-count badges. The template preview lets you flip through every slide.
- **Carousel maker**: a slide strip under the canvas — click to switch, drag to reorder, add blank,
  duplicate, move left/right, delete (with confirmation when the slide has content), up to 20 slides
  (Instagram's limit), PageUp/PageDown to switch. Every slide is edited independently and all slide
  changes are undoable. "n / total" page numbers update by themselves when slides move (numbers you
  rewrote are left alone). A blank design can start with 1–20 slides; Home has *Create Carousel*.
- **Preview**: swipe through all slides (arrows, dots, ← →, touch), see the profile-grid crop of the
  first slide, and for Stories/Reels overlay where Instagram's header, reply bar, caption and buttons
  cover the image.
- **Export**: all slides as one ZIP (`name-01.png`, `name-02.png`, … so they stay in order), as
  separate files, or only the current slide; progress bar with *Stop export*. Same quality rules as
  single images.
- Applying a carousel template inside the editor replaces all slides (after confirming, undoable);
  a single template replaces only the current slide. Resize Design works on all slides at once.

## What works now (Phase 4 — Video Studio)

A deliberately simple editor for behind-the-scenes and product videos (Design Studio → *Videos*,
or Home → *Edit Video*). Formats: Reel / Story 1080×1920, Feed 1080×1350 and 1080×1080.

- **Clips**: add several videos, trim start/end, split at the playhead (`S`), reorder (drag on the
  timeline or Earlier/Later), duplicate, remove, fill or fit the frame, clip volume.
- **Speed**: 0.25× – 4× per clip.
- **Animations** per clip, chosen separately for appear and disappear: fade, fade to white, zoom,
  slide, blur, with adjustable length (or "use on every clip").
- **YUMORI frames**: 8 frames (one window for the video) in the four collections, brand-styled,
  with editable frame text and background colour.
- **Stickers & text**: YUMORI decorations, your brand assets (logo, mascot…), text styles, each with
  its own start/end time, animation (fade, pop, rise, wiggle), size, rotation, opacity; drag on the
  preview to move.
- **YUMORI sound effects**: 15 sounds (typing, mouse click, double click, camera shutter, squish,
  tape, pop, sparkle, ding, chime, boing, ta-da, whoosh, swish up, magic). They are *generated in
  code*, so there are no licence issues. Add at the playhead, drag on the timeline, set volume.
- **Music**: upload your own track (only music you own or have a licence for); volume, start offset,
  fade-out.
- **Export MP4** (H.264 + AAC, 30 fps): Standard (6 Mbps) or High (12 Mbps), progress bar, *Stop
  export*, clear error messages. Export history is kept on the project.
- **Reel cover from this moment**: takes the current video picture into a Reel cover template.
- Undo/redo, auto-save, backup/restore includes video projects; original files are never changed.

**Technology.** Uses the browser's own WebCodecs through [Mediabunny](https://mediabunny.dev)
(MPL-2.0, free, ~770 KB) instead of ffmpeg.wasm (~30 MB+, much slower). Where the browser can't
encode AAC audio, a small WebAssembly AAC encoder (`@mediabunny/aac-encoder`) is loaded. Both are
loaded only when you open the video editor — never on the dashboard or in the image editor.

**Limitations**
- Changing speed also changes the pitch of the clip's own sound.
- No cross-dissolve *between* clips (each clip fades/zooms in and out on its own).
- The finished MP4 is built in memory; keep videos short (Reels-length). Max 1 GB per imported file.
- Needs a browser that can encode H.264 (recent Chrome, Edge, Safari 16.4+). Others get a clear message.
- iPhone HEVC videos play only where the browser can decode them; otherwise the app says how to fix it.

## What works now (Phase 5 — Captions, Planner, Draft Gallery, Campaigns)

- **Caption Studio** (`/captions`): a built-in caption writer (no AI service, works offline) for 10
  caption types × Bahasa Indonesia / English / Bilingual × 5 tones (friendly, cute, dreamy
  storytelling, promotional, minimalist). Pick a product and its details are *copied* into the text
  (the Product Library is never changed). "Another version" rotates wording; call-to-action ideas
  can be tapped in; 2,200-character counter. Hashtag suggestions (brand first), saved hashtag groups,
  caption library with search, filters, favourites, edit, duplicate, delete, and one-tap copy of
  caption + hashtags. Captions can be attached to a design or sent to the planner.
- **Hashtag limit**: Instagram was widely reported to cap posts at 5 hashtags from December 2025
  (some sources still say 30). Suggestions default to 5 and the counter warns above 5.
- **Content Planner** (`/planner`): month, week and list views; drag posts between days and from the
  "Ideas & unscheduled" tray; filter by status (Idea, Draft, Ready, Scheduled, Published), format
  and campaign. Each plan stores title, type, status, date, time, product, linked design and/or
  video, campaign, caption, hashtags, notes and a reminder. Duplicate and delete with confirmation.
  Setting a plan to Published can also mark its linked design Published (your choice).
- **Campaigns**: date range, colour band on the calendar, goal, notes, posts in the campaign with
  progress. Deleting a campaign keeps its posts.
- **Reminders**: shown inside the app (and as a system notification if you allow it) while
  YUMORI STUDIO is open. A web app can't wake itself when closed without a push server, so
  *Add to my calendar (.ics)* exports upcoming posts with alarms for your phone's calendar.
- **Draft Gallery** (Design Studio → My designs): All / Drafts / Ready to publish / Published /
  Favourites / Archived, sort, search names and captions, and a *Details* view with format,
  template, product, created/modified dates, caption, export history and planner links.
  The design editor has a **Caption** tab to write, pick or generate the caption and "Plan this post".
- **Home**: Upcoming content, scheduled and published post counts from the planner, *Write Caption*.
- Deleting a design, video, product or campaign clears links in plans instead of leaving broken ones.
- No automatic Instagram posting: you copy the caption and upload the exported file yourself.

## What works now (Phase 6 — Analytics, Instagram layer, backups)

- **Analytics** (`/analytics`): numbers you type in from *View insights* (reach, impressions/views,
  likes, comments, saves, shares, Reel plays, profile visits, follows) and follower counts you write
  down. An empty box means "not recorded" and is never counted as zero; nothing is estimated.
  - Period presets (7/30/90 days, this month, last month, all time), source switch
    (*Entered by me* / *Imported* / *Both*, with a double-count warning) and format filter.
  - Summary tiles, follower line chart, weekly reach chart, format comparison, top posts
    (by engagement rate, reach, saves, likes or shares), weekly and monthly report tables.
    Every chart has hover/keyboard tooltips and a "Show as table" view.
  - Engagement rate = (likes + comments + saves + shares) ÷ reach × 100, pooled across posts.
  - **CSV import** from Meta Business Suite (Insights → Content → Export): columns are matched
    automatically (English and Indonesian headers) and can be changed; posts already imported are
    skipped; each file can be removed again. Imported rows stay separate from manual ones.
  - **CSV export** of all entries and follower counts.
  - A published plan in the Content Planner has an **Add results** button.
- **Instagram connection** (Settings → Instagram connection): explains what an official connection
  needs. Not connected in this version; no automatic publishing. `src/integrations/instagram.ts`
  is the prepared interface: data from it would be stored with `source: 'instagram'`, and a small
  server (not this browser app) must hold the Meta app secret and access token.
- **Backups**: Home reminds you when you have never backed up, or the last backup is over 7 days
  old with changes since. Restoring offers *Save current data first* before replacing anything.
- **Performance**: every section except Home is lazy-loaded; the video engine loads only in the
  video editor (checked: the dashboard requests no video code).

## Owner login

- The studio opens with a sign-in screen. The first time, you choose a username and password and get
  a **recovery code** (the only way to reset a forgotten password — there is no server to email you).
- Only a salted PBKDF2-SHA-256 hash is stored (`src/auth/auth.ts`). Five wrong tries start a growing
  wait (30 s, doubling, up to 15 min).
- The studio locks when the tab/app is closed, on **Lock studio**, or after inactivity
  (Settings → Login & lock; default 15 minutes). Editors save before locking.
- The login belongs to the device and is not part of backups; restoring keeps the current login.
- Limitation: this keeps other people using the same device out of the app; it does not encrypt
  the data stored in the browser.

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
