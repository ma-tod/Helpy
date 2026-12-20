import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { addStudent, newStudentForm } from '#lib/students/student-picker.server.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ form: await newStudentForm() });

export const actions: Actions = {
	default: async (event) => {
		const result = await addStudent(event);
		if (!('student' in result)) return result;
		redirect(303, resolve('/(app)/admin/students/[id]', { id: result.student.id }));
	}
};
