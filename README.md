# meditationbook-reader

An unofficial, non-commercial reader for *Meditation from Cold Start to Complete Mastery* by "meditationstuff" and collaborators. The original is at https://meditationbook.page/ and its source is at https://github.com/meditationstuff/protocol_1.

The reader is live at https://meditationbookdotpage.beauty/.

This repo holds the reader, not the book. Each build downloads the text from the original source.

    npm install
    npm run build
    npx astro preview

Checks: `npm run check` (every word of the original is on the site, links, the notice), `npm run check:pages` (the pages in Chrome) and `npm run check:sync` (the sync endpoint).

Instructions for changes: `AGENTS.md`, and one file for each feature in `.claude/rules/`.

## Licence

The code of the reader is under the MIT licence (`LICENSE`). You can use it, change it and share it.

The licence does not cover these parts:

- The book. The text belongs to its authors, all rights reserved. Their terms permit lightly transformed editions that link back prominently, with no commercial use and no fee. A site that you build with this code shows their text, so their terms apply to that site.
- The words of the About page (`src/pages/about.astro`) and of the page about wider margins (`src/pages/pdf/wider-margins.astro`), and the three pictures in `public/wider-margins/`. They are the site owner's own words and notes, and each picture shows a page of the book. Write your own.
- The fonts. Each font has its own licence in its folder: ET Book (MIT) in `public/fonts/`, and the fonts of the PDFs (SIL Open Font Licence) in `scripts/pdf-fonts/`.

## A copy of your own

The pages are static files. `npm run build` puts them in `dist/`, and any host of static files can serve them.

Four parts of the live site use the owner's accounts and are not in this repo. A copy needs its own:

- Sync codes and the count of highlights. The two functions in `api/` run on Vercel and keep their data in a private Vercel Blob store (the variable `BLOB_READ_WRITE_TOKEN`). Without them the site still works, and a reader's ticks, stars and highlights stay on one device.
- The limit on requests to those two functions. It is a Vercel Firewall rule on the owner's project.
- The visitor counter. It is GoatCounter, with the site code in the variable `GOATCOUNTER`. A build without the variable has no counter.
- The address of the site.
