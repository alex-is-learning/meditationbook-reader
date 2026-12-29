// The words of the title page that the PDFs and the EPUBs share. The owner reads each sentence here before it goes live.
import { existsSync, readFileSync } from 'node:fs';
import { longDate } from '../../src/lib/book.js';

export const NAME = 'Meditation from Cold Start to Complete Mastery';
export const BY = 'by “meditationstuff” and collaborators';
export const SITE = 'https://meditationbookdotpage.beauty/';
export const SITE_NAME = 'meditationbookdotpage.beauty';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const giveHtml = (donate) => `Please consider donating to Mark: <a href="${esc(donate.patreon)}">${esc(donate.patreon.replace(/^https:\/\/www\./, ''))}</a> or <a href="${esc(donate.paypal)}">PayPal</a>.`;

// The sentence about the corrections of this build, with the count from the apply step. No sentence when there are none.
const fixedLine = () => {
  const file = process.env.CORRECTIONS_OUT ?? 'src/generated/corrections.json';
  const n = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).typos ?? 0 : 0;
  if (!n) return '';
  return `Across the whole book, this edition fixes ${n.toLocaleString('en-GB')} ${n === 1 ? 'typo' : 'typos'} that ${n === 1 ? 'is' : 'are'} still in the original (misspellings, doubled words, missed or wrong words). Mark hasn’t checked the fixes.\n`;
};

// kind is the word for the file: “PDF” or “EPUB”. The rights line stays last: check:pdf takes the text after it as the text of the book.
export const noticeHtml = (upstream, kind) => `This is an unofficial, non-commercial copy of Mark’s book. The original lives at <a href="${esc(upstream.canonicalUrl)}">meditationbook.page</a> and may be newer than this ${kind}.
Copied from <a href="${esc(`${upstream.repoUrl}/commit/${upstream.commitSha}`)}">version ${esc(upstream.commitShortSha)}, ${longDate(upstream.commitDate)}</a>.
${fixedLine()}This copy comes from <a href="${SITE}">${SITE_NAME}</a>.
All rights in the text belong to “meditationstuff” and collaborators.`;
