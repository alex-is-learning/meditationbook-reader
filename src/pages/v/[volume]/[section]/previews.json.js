import { inOrder } from '../../../../lib/book.js';
export const getStaticPaths = () => inOrder.map((s) => ({ params: { volume: String(s.volume), section: s.id }, props: { previews: s.previews } }));
export const GET = ({ props }) => Response.json(props.previews);
