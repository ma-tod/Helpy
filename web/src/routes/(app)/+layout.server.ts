import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
	// hooks.server.ts only lets logged-in accounts with accepted terms in here.
	const account = locals.account!;
	return { account: { name: account.name, privileges: account.privileges } };
};
