import { loadLegal } from '#lib/legal/legal.server.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => ({ legal: await loadLegal(fetch) });
