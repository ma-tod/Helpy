import { error, fail } from '@sveltejs/kit';
import { MEMBER_MESSAGE_MAX } from '#lib/forms.js';
import { toReviewReport } from '#lib/partnerships/report-review.js';
import { createApi } from '#lib/server/api/client.js';
import { loadAll, subjectLabel } from '#lib/server/api/load.js';
import { pickableStudents } from '#lib/students/student-picker.server.js';
import type { Actions, PageServerLoad } from './$types';

/** All reports at once: the page filters them itself (tab and search are in the address). */
export const load: PageServerLoad = async ({ fetch, locals }) => {
	const api = createApi(fetch, locals.token);
	const [{ drafts }, { partnerships }, { students }, { accounts }, subjects] = await loadAll(
		'reports',
		[
			api.GET('/api/v1/partnership-drafts'),
			api.GET('/api/v1/partnerships'),
			api.GET('/api/v1/students'),
			api.GET('/api/v1/accounts'),
			api.GET('/api/v1/subjects')
		]
	);
	const label = subjectLabel(subjects);
	const existing = new Set(partnerships.map((p) => p.id));
	return {
		reports: drafts.map((d) => toReviewReport(d, accounts, existing, label)),
		students: pickableStudents(students, accounts)
	};
};

export const actions: Actions = {
	/** `choice` is `new`, `other` (then `student_id` is the picked one) or the id of a suggested student. */
	accept: async ({ request, fetch, locals }) => {
		const data = await request.formData();
		const text = (key: string) => {
			const value = data.get(key);
			return typeof value === 'string' ? value : '';
		};
		const choice = text('choice');
		if (!choice) return fail(400, { missing: 'choice' });
		const student_id = choice === 'other' ? text('student_id') : choice;
		if (!student_id) return fail(400, { missing: 'student' });
		// The field has a maxlength; longer only comes from outside the page.
		const member_message = text('member_message').trim().slice(0, MEMBER_MESSAGE_MAX);

		const { response } = await createApi(fetch, locals.token).POST(
			'/api/v1/partnership-drafts/{draft_id}/accept',
			{
				params: { path: { draft_id: text('id') } },
				body: choice === 'new' ? { member_message } : { student_id, member_message }
			}
		);
		if (response.ok) return { done: 'accept' };
		// The tutor withdrew it, another admin decided or the student was deleted.
		if ([404, 409, 422].includes(response.status)) return fail(409, { changed: true });
		error(502, `API answered ${response.status} when accepting a report`);
	},
	decline: async ({ request, fetch, locals }) => {
		const id = (await request.formData()).get('id');
		const { response } = await createApi(fetch, locals.token).POST(
			'/api/v1/partnership-drafts/{draft_id}/decline',
			{ params: { path: { draft_id: typeof id === 'string' ? id : '' } } }
		);
		if (response.ok) return { done: 'decline' };
		if ([404, 409, 422].includes(response.status)) return fail(409, { changed: true });
		error(502, `API answered ${response.status} when declining a report`);
	}
};
