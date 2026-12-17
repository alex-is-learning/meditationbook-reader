import { inOrder, timeOf } from '../lib/book.js';

const rows = inOrder.map((s) => [s.title, `Volume ${s.volume}, ${timeOf(s)}`, s.route, s.gloss ?? '']);
const small = inOrder.filter((s) => s.subItems.length > 100).flatMap((s) => s.subItems.filter((x) => x.id).map((x) => [x.title, 'Small practice', `${s.route}#${x.id}`, '']));
export const GET = () => Response.json([...rows, ...small]);
