<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import { toast } from 'svelte-sonner';
	import { superForm, intProxy } from 'sveltekit-superforms';
	import { enhance as kitEnhance } from '$app/forms';
	import Field from '#lib/components/field.svelte';
	import NativeSelect from '#lib/components/native-select.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { GENDERS, YEARS, errorText, genderLabels } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import { deleteText } from '#lib/students.js';
	import StudentCard from './student-card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Student = (typeof data.students)[number];

	const isTeacher = $derived(data.account.privileges === 'teacher');

	// One form for adding and editing: an empty `id` adds a student.
	let formOpen = $state(false);
	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const { form, errors, submitting, enhance, reset } = superForm(data.form, {
		onUpdated({ form }) {
			if (!form.valid) return;
			formOpen = false;
			toast.success(form.data.id ? m.students_saved() : m.students_added({ name: form.data.name }));
		}
	});
	const year = intProxy(form, 'year', { empty: 'undefined' });

	function add() {
		reset();
		formOpen = true;
	}

	function edit(student: Student) {
		const { id, name, gender, year, email } = student;
		reset({ data: { id, name, gender, year, email: email ?? '', link_to_me: false } });
		formOpen = true;
	}

	// The student asked about in the delete dialog.
	let toDelete = $state<Student | null>(null);
	let deleting = $state(false);
	const firstName = (name: string) => name.trim().split(/\s+/)[0];
</script>

<svelte:head><title>{m.nav_my_students()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<PageHeader title={m.nav_my_students()} intro={m.students_intro()} />

	<div class="grid grid-cols-[repeat(auto-fit,minmax(min(400px,100%),1fr))] gap-5">
		{#each data.students as student (student.id)}
			<StudentCard {student} onedit={() => edit(student)} ondelete={() => (toDelete = student)} />
		{/each}
		<button
			type="button"
			class="flex min-h-[200px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-control-border p-6 text-center hover:bg-card desktop:rounded-xl"
			onclick={add}
		>
			<span
				class="inline-flex size-[52px] items-center justify-center rounded-lg bg-primary text-primary-foreground"
			>
				<PlusIcon class="size-6" aria-hidden="true" />
			</span>
			<strong class="font-heading text-lg font-bold">{m.students_add()}</strong>
		</button>
	</div>
</div>

<Dialog.Root bind:open={formOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>{$form.id ? m.students_edit() : m.students_add()}</Dialog.Title>
		</Dialog.Header>
		<form method="POST" action="?/save" novalidate class="flex flex-col gap-5" use:enhance>
			<input type="hidden" name="id" value={$form.id} />
			<Field id="student-name" label={m.field_name()} error={errorText($errors.name)}>
				{#snippet children(props)}
					<Input
						{...props}
						name="name"
						placeholder={m.students_name_placeholder()}
						bind:value={$form.name}
					/>
				{/snippet}
			</Field>
			<div class="grid gap-5 desktop:grid-cols-2">
				<Field id="student-gender" label={m.field_gender()} error={errorText($errors.gender)}>
					{#snippet children(props)}
						<NativeSelect {...props} name="gender" bind:value={$form.gender}>
							<option value="" disabled>{m.select_placeholder()}</option>
							{#each GENDERS as gender (gender)}
								<option value={gender}>{genderLabels[gender]()}</option>
							{/each}
						</NativeSelect>
					{/snippet}
				</Field>
				<Field id="student-year" label={m.field_year()} error={errorText($errors.year)}>
					{#snippet children(props)}
						<NativeSelect {...props} name="year" bind:value={$year}>
							<option value="" disabled>{m.select_placeholder()}</option>
							{#each YEARS as option (option)}
								<option value={String(option)}>{m.year_option({ year: option })}</option>
							{/each}
						</NativeSelect>
					{/snippet}
				</Field>
			</div>
			<Field id="student-email" label={m.students_email_label()} error={errorText($errors.email)}>
				{#snippet children(props)}
					<Input {...props} name="email" type="email" autocomplete="off" bind:value={$form.email} />
				{/snippet}
			</Field>
			<!-- Only when adding: the API links a student on creation only. -->
			{#if isTeacher && !$form.id}
				<div class="flex items-center justify-between gap-4 border-t pt-5">
					<label for="student-link" class="flex flex-col gap-0.5">
						<span class="font-semibold">{m.students_link()}</span>
						<span class="text-[15px] text-muted-foreground">{m.students_link_hint()}</span>
					</label>
					<Switch id="student-link" name="link_to_me" bind:checked={$form.link_to_me} />
				</div>
			{/if}
			<Dialog.Footer>
				<Dialog.Close>
					{#snippet child({ props })}
						<Button variant="outline" {...props}>{m.cancel()}</Button>
					{/snippet}
				</Dialog.Close>
				<Button type="submit" disabled={$submitting}>
					{$submitting ? m.sending() : $form.id ? m.save() : m.students_add()}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

<AlertDialog.Root
	open={toDelete !== null}
	onOpenChange={(open) => {
		if (!open) toDelete = null;
	}}
>
	<AlertDialog.Content>
		{#if toDelete}
			{@const student = toDelete}
			<AlertDialog.Header>
				<AlertDialog.Title>{m.students_delete_title({ name: student.name })}</AlertDialog.Title>
				<AlertDialog.Description>{deleteText(student.summary)}</AlertDialog.Description>
			</AlertDialog.Header>
			<form
				method="POST"
				action="?/delete"
				use:kitEnhance={() => {
					// `student` follows `toDelete`, which is cleared below; keep the name for the toast.
					const { name } = student;
					deleting = true;
					return async ({ result, update }) => {
						await update();
						deleting = false;
						if (result.type === 'success') {
							toDelete = null;
							toast.success(m.students_deleted({ name }));
						}
					};
				}}
			>
				<input type="hidden" name="id" value={student.id} />
				<AlertDialog.Footer>
					<AlertDialog.Cancel>{m.keep()}</AlertDialog.Cancel>
					<Button type="submit" variant="destructive" disabled={deleting}>
						<Trash2Icon />{m.students_delete_label({ name: firstName(student.name) })}
					</Button>
				</AlertDialog.Footer>
			</form>
		{/if}
	</AlertDialog.Content>
</AlertDialog.Root>
