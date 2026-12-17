import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const dir = process.env.UPSTREAM_DIR ?? '.upstream';
const git = (...a) => execFileSync('git', a, { stdio: 'inherit' });

if (existsSync(`${dir}/.git`)) {
  git('-C', dir, 'fetch', '--depth', '60', 'origin', 'HEAD');
  git('-C', dir, 'reset', '--hard', 'FETCH_HEAD');
} else {
  git('clone', '--depth', '60', 'https://github.com/meditationstuff/protocol_1.git', dir);
}
