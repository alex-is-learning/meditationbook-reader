// The font files that a server needs to draw a quote card, each with the family name that it gets there.
// @napi-rs/canvas draws one file for both styles under one family name, and a file that is registered twice changes what its first name draws.
// So each file is here once, and each italic file has a name of its own. A browser needs none of this: it has the fonts of the page and of the system.
export const FONT_FILES = [
  ['public/fonts/et-book-roman-line-figures.woff', 'ET Book'],
  ['public/fonts/et-book-display-italic-old-style-figures.woff', 'ET Book Italic'],
  ['scripts/pdf-fonts/Tinos-Regular.ttf', 'Tinos'],
  ['scripts/pdf-fonts/Tinos-Italic.ttf', 'Tinos Italic'],
  ['scripts/pdf-fonts/NotoSerifJP-Regular-subset.ttf', 'Noto Serif JP'],
  ['scripts/pdf-fonts/NotoEmoji-Regular-subset.ttf', 'Noto Emoji'],
  ['scripts/pdf-fonts/NotoMusic-Regular-subset.ttf', 'Noto Music'],
];
// What drawCard gets as card.fonts on a server.
export const SERVER_FONTS = { italic: '"ET Book Italic", "Tinos Italic"' };
