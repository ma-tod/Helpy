import type { Request } from '#lib/server/api/client.js';
import { changedSubjects, toSubjectRows } from '#lib/subject-rows.js';
import type { RequestEditData } from './schema';

/** A request as its edit form shows it. */
export function requestFormData(request: Request): RequestEditData {
	return { ...toSubjectRows(request.subjects), public_info: request.public_info };
}

/** Only what the form changed. */
export function requestChanges(data: RequestEditData, request: Request) {
	const subjects = changedSubjects(data, request.subjects);
	return {
		...(subjects && { subjects }),
		...(data.public_info !== request.public_info && { public_info: data.public_info })
	};
}
