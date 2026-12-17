# BAKE — meditationbook-reader (2026-12-17)
Goal: a private, working reader for Mark Lippmann's book, compiled from meditationstuff/protocol_1 on every build, with a daily sync.
Budget: 3 hours, started 2026-12-17T14:32:15Z
Lead: Fable 5.2; workers: Sonnet
Spec: /Users/alexanderlarge/coding/organisation/vault/3 Projects/learning/meditation-from-cold-start/Meditationbook reader — architecture and UI spec (2026-12-17).md
Ticket: ADM-133
Your call: Astro + Pagefind + Vercel. Front matter = "Start here" strip above Shelf 1 (spec Q3).
Don't touch: upstream repo, meditationbook-map, public visibility, domain (Q1), any message to Mark (Q2).

## Rubric
- [x] All of Mark's text is in the built site, word for word, against his own built index.html (mechanical: npm run check:text)
- [x] No broken internal link or anchor in dist, including the five named in the spec (mechanical: npm run check:links)
- [x] The compiler runs clean on upstream HEAD and on an older commit (mechanical: npm run check:older)
- [x] No sideways scroll at 390 px, no console errors, read state, lenses, filters, popovers and export/import work, search under 100 ms (mechanical: npm run check:pages)
- [x] Every page links to its place on meditationbook.page and shows the unofficial non-commercial notice and the upstream commit and date (mechanical: npm run check:notice)
- [x] The daily sync workflow ran on GitHub, and a private deployment serves the site (mechanical: run URL + HTTP check): https://github.com/alex-is-learning/meditationbook-reader/actions/runs/50085237607, and https://meditationbook-reader.vercel.app/ gives 302 to a visitor with no login, 200 to Alex
- [x] The home page shows all nine volumes at 1409 x 749 and a fresh reader can say what to read first (judgement)

## Decisions
| Decision | Default taken | How to reverse |
|---|---|---|
| Interface | Contents rows, one strip per volume, one scale bar. The spec had cards and tiles. Alex said to trust the spec on infrastructure, not on design | `src/pages/index.astro`, `src/components/Row.astro` |
| "Most cross-referenced" lens (spec section 6) | Not built. Only 16 sections have 3 or more referrers. Each section page lists what links to it | data is in `inLinkCount`, `referencedBy` |
| Group headings | A parent with children and under 150 words of its own sits on the volume page. The spec said 20 words | `INLINE_INTRO_WORDS` in the compiler |
| Guided tour | A link to a group means the whole group: 111 sections, 6.5 hours | `guidedTour` in the compiler |
| "Finished" | Not used. Only the author's own draft and stub marks show | `src/pages/index.astro` |
| Privacy | Vercel login on every deployment, `noindex`, private repo | Vercel project settings, Deployment Protection |
| Version that deploys | The commit in `upstream-state.json`. Only the sync moves it, after the checks | `scripts/fetch-upstream.mjs` |

## Correction ladder
| Mistake (seen twice) | Rung fixed at | Where |
|---|---|---|
| Text lost without a sound (nesting over 20 levels, then appendix files with no id) | code: check | `check:text`, `check:altered` |
| Markup from the text reached a page (a tag after two backslashes) | code: compiler and check | `render()`, `check:altered` |
| Search put the wrong thing first (p29 before p2, nonsense with a result) | code: check | title search in `app.js`, `check:pages` |

## Log
- Built the compiler and the pages. A Sonnet worker wrote the five checks and their self-test without sight of the compiler. It found 1,900 lost words.
- Live privately on Vercel. The sync ran on GitHub: https://github.com/alex-is-learning/meditationbook-reader/actions/runs/50083889739. A test with an older recorded version made the sync commit, and that commit deployed.
- Review 1 (Opus, text and licence) and review 2 (Sonnet, first-time reader) found 7 and 11 faults. All that were seen are corrected in 951b4a7. Both tested again and passed it. The small faults from the second pass are corrected too. Two stay: a shortened gloss can end inside an open bracket, and `<word>` in backticks would show an escaped sign (the book has none).
