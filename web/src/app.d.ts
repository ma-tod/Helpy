// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { Account } from '#lib/server/api/client.js';

declare global {
	namespace App {
		interface Locals {
			/** The logged-in account, loaded by `hooks.server.ts` on every request. */
			account: Account | null;
			/** Its access token, for API calls on its behalf. */
			token: string | null;
		}
		namespace Superforms {
			/** Form-wide problems (`message(form, ...)`); the page shows them as an alert. */
			type Message =
				| 'not_allowed'
				| 'credentials'
				| 'changed'
				| 'closed'
				| 'saved'
				| 'sent'
				| 'too_many'
				| 'invalid_link';
		}
	}
}

export {};
