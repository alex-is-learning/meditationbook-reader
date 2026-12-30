# meditationbook-reader

An unofficial, non-commercial reader for *Meditation from Cold Start to Complete Mastery* by "meditationstuff" and collaborators. The original is at https://meditationbook.page/ and its source is at https://github.com/meditationstuff/protocol_1.

The reader is live at https://meditationbookdotpage.beauty/.

This repo holds the reader, not the book. Each build downloads the text from the original source. Then it applies the owner's list of small corrections to typos (`src/config/corrections.json`: fingerprints and new letters, no sentence of the book; a fix of word order holds two or three of its words in their new order). A copy with `"fixes": []` in that file shows the original text.

    npm install
    npm run build
    npx astro preview

Checks: `npm run check` (every word of the book is on the site, the corrections change no other character, links, the notice), `npm run check:pages` (the pages in Chrome) and `npm run check:sync` (the sync endpoint).

Instructions for changes: `AGENTS.md`, and one file for each feature in `.claude/rules/`.

## Licence

The code of the reader is under the MIT licence (`LICENSE`). You can use it, change it and share it.

The licence does not cover these parts:

- The book. The text belongs to its authors, all rights reserved. Their terms permit lightly transformed editions that link back prominently, with no commercial use and no fee. A site that you build with this code shows their text, so their terms apply to that site.
- The words of the About page (`src/pages/about.astro`) and of the page about wider margins (`src/pages/pdf/wider-margins.astro`), and the three pictures in `public/wider-margins/`. They are the site owner's own words and notes, and each picture shows a page of the book. Write your own. The two pictures in `public/about/` are screenshots of posts on X, and each post belongs to its writer.
- The fonts. Each font has its own licence in its folder: ET Book (MIT) in `public/fonts/`, and the fonts of the PDFs (SIL Open Font Licence) in `scripts/pdf-fonts/`.

## A copy of your own

The pages are static files. `npm run build` puts them in `dist/`, and any host of static files can serve them.

Five parts of the live site use the owner's accounts or host and are not in this repo. A copy needs its own:

- Sync codes and the count of highlights. Two functions in `api/` (`sync.js`, `popular.js`) run on Vercel and keep their data in a private Vercel Blob store (the variable `BLOB_READ_WRITE_TOKEN`). Without them the site still works, and a reader's ticks, stars and highlights stay on one device.
- The link of a quote card. Two more functions in `api/` (`quote.js`, `quote-card.js`) run on Vercel, and `vercel.json` gives them their addresses and their fonts. They keep no data. On a host of static files only, a reader can still make a picture and copy or download it, and the link of a card leads nowhere.
- The limit on requests to these functions. It is a set of Vercel Firewall rules on the owner's project.
- The visitor counter. It is GoatCounter, with the site code in the variable `GOATCOUNTER`. A build without the variable has no counter.
- The address of the site.
