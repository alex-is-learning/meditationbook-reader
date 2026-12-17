# BAKE — meditationbook-reader (2026-12-17)
Goal: a private, working reader for Mark Lippmann's book, compiled from meditationstuff/protocol_1 on every build, with a daily sync.
Budget: 3 hours, started 2026-12-17T14:32:15Z
Lead: Fable 5.2; workers: Sonnet
Spec: /Users/alexanderlarge/coding/organisation/vault/3 Projects/learning/meditation-from-cold-start/Meditationbook reader — architecture and UI spec (2026-12-17).md
Ticket: ADM-133
Your call: Astro + Pagefind + Vercel. Front matter = "Start here" strip above Shelf 1 (spec Q3).
Don't touch: upstream repo, meditationbook-map, public visibility, domain (Q1), any message to Mark (Q2).

## Rubric
- [ ] All of Mark's text is in the built site, word for word, against his own built index.html (mechanical: npm run check:text)
- [ ] No broken internal link or anchor in dist, including the five named in the spec (mechanical: npm run check:links)
- [ ] The compiler runs clean on upstream HEAD and on an older commit (mechanical: npm run check:older)
- [ ] No sideways scroll at 390 px, no console errors, read state, lenses, filters, popovers and export/import work, search under 100 ms (mechanical: npm run check:pages)
- [ ] Every page links to its place on meditationbook.page and shows the unofficial non-commercial notice and the upstream commit and date (mechanical: npm run check:notice)
- [ ] The daily sync workflow ran on GitHub, and a private deployment serves the site (mechanical: run URL + HTTP check)
- [ ] The home page shows all nine volumes at 1409 x 749 and a fresh reader can say what to read first (judgement)

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|

## Log
