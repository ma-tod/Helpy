import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	// Admins have their own overview.
	if (locals.account?.privileges === 'admin') redirect(303, '/admin');
};
