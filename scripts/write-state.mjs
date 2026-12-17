import { readFileSync, writeFileSync } from 'node:fs';

const { commitSha, commitShortSha, commitDate } = JSON.parse(readFileSync('src/generated/book.json', 'utf8')).upstream;
writeFileSync('upstream-state.json', JSON.stringify({ commitSha, commitShortSha, commitDate }, null, 2) + '\n');
