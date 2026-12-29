import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const { MISSING, BUILD, RECORD } = process.env;
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' }).trim();

function keep(title, body) {
  const open = JSON.parse(gh('issue', 'list', '--state', 'open', '--limit', '100', '--json', 'number,title')).find((i) => i.title === title)?.number;
  if (body && open) gh('issue', 'edit', String(open), '--body', body);
  else if (body) gh('issue', 'create', '--title', title, '--body', body);
  else if (open) gh('issue', 'close', String(open), '--comment', 'Correct again in the latest sync.');
  console.log(`${title}: ${body || 'no'}`);
}

keep('The address of the book does not answer', MISSING && 'https://github.com/meditationstuff/protocol_1 did not answer three times. The site still shows the previous version. If the repo has a new address, change it in `scripts/fetch-upstream.mjs` and `.github/workflows/sync.yml`.');

if (BUILD !== 'skipped') {
  const parts = [];
  if (BUILD !== 'success') {
    const log = existsSync('build.log') ? readFileSync('build.log', 'utf8').split('\n').slice(-60).join('\n') : 'no log';
    parts.push(`The build or a check failed, so the site still shows the previous version.\n\n\`\`\`\n${log}\n\`\`\``);
  } else if (RECORD === 'failure') {
    parts.push('The checks passed, but the push of `upstream-state.json` failed, so the site still shows the previous version. The next run tries again.');
  }
  if (existsSync('src/generated/warnings.json')) {
    const { warnings } = JSON.parse(readFileSync('src/generated/warnings.json', 'utf8'));
    const real = warnings.filter((w) => w.kind !== 'known');
    if (real.length) parts.push('Parts of the book that changed place:\n\n' + real.map((w) => `- ${w.message}`).join('\n'));
  }
  keep('The book changed and the reader needs a look', parts.join('\n\n'));
}

// A dropped correction is no fault. Many at one time mean that the list is old: the book has the corrections now, or a part of it moved.
if (BUILD === 'success' && existsSync('src/generated/corrections.json')) {
  const c = JSON.parse(readFileSync('src/generated/corrections.json', 'utf8'));
  keep('Many corrections no longer match the book', c.dropped > c.total / 10 && `${c.dropped} of the ${c.total} records in \`src/config/corrections.json\` match no place in the newest version of the book. The site shows the book's own words at those places, and the checks passed. If the book has these corrections now, nothing is wrong, and the list can lose those records. If not, the list needs to be made again for this version of the book. This issue closes by itself at the first sync that builds a new version of the book with a fresh list: close it by hand before that if the list is new.`);
}
