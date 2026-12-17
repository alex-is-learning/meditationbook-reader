import { book } from '../lib/book.js';
export const GET = () => Response.json(book.front.previews);
