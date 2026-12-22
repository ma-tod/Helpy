import { error, type RequestEvent } from '@sveltejs/kit';
import { fail, setError, superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import type { Gender } from '#lib/forms.js';
import { createApi, type Account, type Student } from '#lib/server/api/client.js';
import { studentSchema } from './schema';
import { isYearRefused } from '#lib/years.js';

const schema = zod4(studentSchema);

export const newStudentForm = () => superValidate(schema);

export interface PickableStudent {
	id: string;
	name: string;
	year: number;
	/** Who added the student; null if that account is deleted. */
	owner: string | null;
}

export function pickableStudents(students: Student[], accounts: Account[]): PickableStudent[] {
	const names = new Map(accounts.map((a) => [a.id, a.name]));
	return students.map(({ id, name, year, created_by }) => ({
		id,
		name,
		year,
		owner: names.get(created_by) ?? null
	}));
}

/** The page's `student` action: adds a student that isn't there yet and hands it back, for the dialog to pick. */
export async function addStudent({ request, fetch, locals }: RequestEvent) {
	const form = await superValidate(request, schema);
	if (!form.valid) return fail(400, { form });

	const { name, gender, year, email } = form.data;
	const {
		data,
		error: failure,
		response
	} = await createApi(fetch, locals.token).POST('/api/v1/students', {
		body: {
			name,
			gender: gender as Gender,
			year: year as number,
			email: email || null,
			link_to_me: false
		}
	});
	if (!data) {
		// The API checks email addresses more strictly; the form has checked everything else.
		if (isYearRefused(failure)) return setError(form, 'year', 'year_not_allowed');
		if (response.status === 422) return setError(form, 'email', 'email_invalid');
		error(502, `API answered ${response.status} when adding a student`);
	}
	const student: PickableStudent = {
		id: data.id,
		name,
		year: data.year,
		owner: locals.account?.name ?? null
	};
	return { form, student };
}
