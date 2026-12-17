import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const dir = process.env.UPSTREAM_DIR ?? '.upstream';
const git = (...a) => execFileSync('git', a, { stdio: 'inherit' });

// The daily sync asks for the newest version and checks it. Every other build uses the version that passed the checks.
const want = process.env.SYNC === '1' ? 'HEAD' : JSON.parse(readFileSync('upstream-state.json', 'utf8')).commitSha;

if (!existsSync(`${dir}/.git`)) {
  git('init', '-q', dir);
  git('-C', dir, 'remote', 'add', 'origin', 'https://github.com/meditationstuff/protocol_1.git');
}
git('-C', dir, 'fetch', '-q', '--depth', '60', 'origin', want);
git('-C', dir, 'checkout', '-q', '--force', '--detach', 'FETCH_HEAD');
