---
paths:
  - "api/sync.js"
  - "lib/sync.js"
  - "lib/store.js"
  - "lib/merge.js"
  - "scripts/checks/sync.mjs"
  - "scripts/checks/sync-live.mjs"
  - "src/scripts/app.js"
  - "src/layouts/Base.astro"
---

# Sync code

A reference such as (see "PDFs") names a section of `AGENTS.md` or a topic file in this folder. The table "Topics" in `AGENTS.md` lists them.

A reader can keep the same ticks on each device with no account. Alex chose this on 18 Dec 2026.

- The header has "Save your progress". It opens the box with "Make a sync code", as "N of 296 read" does. When the browser has a code, that button is gone and the count has a tick, “0 of 296 read ✓” (`data-tick`; the count button, `data-read-button`, then has the label “Progress saved” as a `data-tip`): the owner asked for one button less on 20 Dec 2026. The attribute `data-saved` on `<html>` does it, set by `showSync()` and, before the first paint, by the inline script in the `<head>` of `Base.astro`. After a sync that failed the attribute goes, and the button comes back with "Not saved yet". The button keeps the text "Progress saved" while it is hidden, and some checks read it. Below 900 px only the home page shows it. The browser makes 16 random characters (no I, L, O or U). The reader types the code on a second device, or opens a link that carries it after the `#` sign. The link only fills the box, and the reader clicks "Use this code". Do not make a link join a device by itself: a link from a stranger then takes the ticks of the reader.
- `api/sync.js` is the only server code: one POST endpoint at `/api/sync/`. The logic is `handle()` in `lib/sync.js`. The store is a private Vercel Blob store, `meditationbook-ticks`, in London (`lib/store.js`, token `BLOB_READ_WRITE_TOKEN` on the host and in the git-ignored `.env.local`).
- The store holds one file for each reader: `sync/<hash of the code>.json` with `{ read, unread, star, unstar }`, each a list of section ids with a time, and when the reader has highlights `hl` and `hlGone` (see "Highlights and notes": the highlights are encrypted in the browser). It holds no code, name, email or address. Do not add a field to it without a new line in the box that tells the reader.
- `lib/merge.js` is the one rule for the page and the server: for each section the newest mark wins. `unread` holds the time of each un-tick, so that an un-tick reaches the other devices. Do not write a second copy of this rule. `okId` in the same file is the one test of a section id.
- The server changes a time in the future to its own time. When no tick changed in the browser during the request, the page takes the answer as its new ticks and does not merge it. Keep this: a device with a fast clock otherwise wins each later conflict. A device with a slow clock can lose its own newer un-tick. That is the limit of "the newest time wins".
- Only the device that made a code can start a record (`make: true`). A code with a typing error finds nothing, and the box says so.
- "Delete the copy on the site" removes the file. Each browser keeps its own ticks in `localStorage` (`mfcstcm_read_v1`) and its code and un-tick times in `mfcstcm_sync_v1`.
- `npm run dev` has no endpoint. Test sync with `npm run check:pages`, which serves `/api/sync/` from memory, or on the deployed site.
- The Vercel Firewall has one rule, "Sync request limit": 30 requests a minute from one address to `/api/sync`, then HTTP 429 (`vercel firewall rules list`). The rule is a project setting and is not in the repo. A record never expires. Each page view by a reader with a code makes one request. Use above the included Blob amounts of the Vercel plan costs money.
