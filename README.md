# meditationbook-reader

An unofficial, non-commercial reader for *Meditation from Cold Start to Complete Mastery* by "meditationstuff" and collaborators. The original is at https://meditationbook.page/ and its source is at https://github.com/meditationstuff/protocol_1.

The reader is live at https://meditationbookdotpage.beauty/.

This repo holds the reader, not the book. Each build downloads the text from the original source.

    npm install
    npm run build
    npx astro preview

Checks: `npm run check` (every word of the original is on the site, links, the notice), `npm run check:pages` (the pages in Chrome) and `npm run check:sync` (the sync endpoint).

Instructions for changes: `AGENTS.md`. The text belongs to its authors, all rights reserved. Their terms permit lightly transformed editions that link back prominently, with no commercial use and no fee. The ET Book font is under the MIT licence in `public/fonts/`.
