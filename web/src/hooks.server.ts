import { redirect } from '@sveltejs/kit';
import { API_URL } from '$app/env/private';
import { sequence, type Handle, type HandleFetch } from '@sveltejs/kit/hooks';
import { getTextDirection } from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { guard } from '#lib/server/auth/guard.js';
import { loadSession } from '#lib/server/auth/session.js';

const handleParaglide: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ request, locale }) =>
		resolve(
			{ ...event, request },
			{
				transformPageChunk: ({ html }) =>
					html
						.replace('%paraglide.lang%', locale)
						.replace('%paraglide.dir%', getTextDirection(locale))
			}
		)
	);

/** Loads the account from the session cookies and keeps people off pages they may not see. */
const handleSession: Handle = async ({ event, resolve }) => {
	const session = await loadSession(event.cookies, event.fetch);
	event.locals.account = session?.account ?? null;
	event.locals.token = session?.token ?? null;

	const target = guard(event.route.id, event.locals.account, event.url);
	if (target) redirect(303, target);
	return resolve(event);
};

export const handle = sequence(handleParaglide, handleSession);

export const handleFetch: HandleFetch = ({ event, request, fetch }) => {
	if (new URL(request.url).origin !== new URL(API_URL).origin) return fetch(request);
	const headers = new Headers(request.headers);
	headers.set('x-forwarded-for', event.getClientAddress());
	return fetch(new Request(request, { headers }));
};
