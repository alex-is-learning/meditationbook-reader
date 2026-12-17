import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const outcome = process.argv[2];
const TITLE = 'The book changed and the reader needs a look';
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' }).trim();

const parts = [];
if (outcome === 'missing') {
  parts.push('https://github.com/meditationstuff/protocol_1 did not answer three times. The site still shows the previous version. If the repo has a new address, change it in `scripts/fetch-upstream.mjs` and `.github/workflows/sync.yml`.');
} else if (outcome !== 'success') {
  const log = existsSync('build.log') ? readFileSync('build.log', 'utf8').split('\n').slice(-60).join('\n') : 'no log';
  parts.push(`The build or a check failed, so the site still shows the previous version.\n\n\`\`\`\n${log}\n\`\`\``);
}
if (existsSync('src/generated/warnings.json')) {
  const { warnings } = JSON.parse(readFileSync('src/generated/warnings.json', 'utf8'));
  const real = warnings.filter((w) => w.kind !== 'known');
  if (real.length) parts.push((outcome === 'success' ? 'The new version is live. These parts changed place:' : 'The compiler gave these warnings:') + '\n\n' + real.map((w) => `- ${w.message}`).join('\n'));
}

const open = JSON.parse(gh('issue', 'list', '--state', 'open', '--search', `in:title "${TITLE}"`, '--json', 'number'))[0]?.number;
if (parts.length && open) gh('issue', 'edit', String(open), '--body', parts.join('\n\n'));
else if (parts.length) gh('issue', 'create', '--title', TITLE, '--body', parts.join('\n\n'));
else if (open) gh('issue', 'close', String(open), '--comment', 'Correct again in the latest sync.');
console.log(parts.length ? parts.join('\n\n') : 'nothing needs a person');
