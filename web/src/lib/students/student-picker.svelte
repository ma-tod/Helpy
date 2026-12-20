<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import Picker from '#lib/components/picker.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { StudentData } from '#lib/students/schema.js';
	import StudentFields from '#lib/students/student-fields.svelte';
	import type { PickableStudent } from './student-picker.server';

	/**
	 * Picks a student, posted as `student_id`. One that isn't there yet can be added in the same dialog (the page's
	 * `student` action, see `student-picker.server.ts`), so nothing already filled in on the page gets lost.
	 */
	let {
		students,
		newStudent,
		value = $bindable(),
		error
	}: {
		students: PickableStudent[];
		newStudent: SuperValidated<StudentData>;
		value: string;
		error: string | null;
	} = $props();

	let open = $state(false);
	let adding = $state(false);
	let added = $state<PickableStudent[]>([]);

	const items = $derived(
		[...added, ...students.filter((s) => !added.some((a) => a.id === s.id))].map((s) => ({
			id: s.id,
			name: s.name,
			about: `${m.year_option({ year: s.year })} · ${s.owner ?? m.requests_owner_deleted()}`
		}))
	);

	// svelte-ignore state_referenced_locally
	const superform = superForm(newStudent, {
		// Loading the page's data again would reset the page's own form.
		invalidateAll: false,
		onUpdate({ form, result }) {
			if (!form.valid || result.type !== 'success') return;
			const student = result.data.student as PickableStudent;
			added.push(student);
			toast.success(m.students_added({ name: student.name }));
			value = student.id;
			open = false;
		}
	});
	const { submitting, enhance, reset } = superform;

	async function show(view: 'list' | 'add', name = '') {
		if (view === 'add') reset({ data: { name } });
		adding = view === 'add';
		await tick();
		document.getElementById(adding ? 'student-name' : 'student-search')?.focus();
	}
</script>

{#snippet addForm()}
	<Dialog.Header>
		<Dialog.Title>{m.students_add()}</Dialog.Title>
		<Dialog.Description>{m.student_picker_add_text()}</Dialog.Description>
	</Dialog.Header>
	<form method="POST" action="?/student" novalidate class="flex flex-col gap-5" use:enhance>
		<StudentFields {superform} />
		<Dialog.Footer>
			<Button variant="outline" onclick={() => show('list')}>{m.back()}</Button>
			<Button type="submit" disabled={$submitting}>
				{$submitting ? m.sending() : m.students_add()}
			</Button>
		</Dialog.Footer>
	</form>
{/snippet}

<Picker
	id="student"
	name="student_id"
	label={m.requests_student()}
	title={m.student_picker_title()}
	searchLabel={m.student_picker_search()}
	{items}
	bind:value
	{error}
	bind:open
	onopen={() => (adding = false)}
	instead={adding ? addForm : undefined}
>
	{#snippet action(notFound: string)}
		<!-- Nobody found: that is most likely the name to add. -->
		<Button variant="outline" class="desktop:mr-auto" onclick={() => show('add', notFound)}>
			<PlusIcon />{m.students_add()}
		</Button>
	{/snippet}
</Picker>
