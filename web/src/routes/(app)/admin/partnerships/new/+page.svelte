<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import Alert from '#lib/components/alert.svelte';
	import BackLink from '#lib/components/back-link.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import Picker from '#lib/components/picker.svelte';
	import MemberMessageField from '#lib/components/member-message-field.svelte';
	import SubjectRows from '#lib/components/subject-rows.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import { tutorYearLabel } from '#lib/years.js';
	import StudentPicker from '#lib/students/student-picker.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const superform = superForm(data.form, {
		dataType: 'form',
		onResult({ result }) {
			if (result.type === 'redirect') toast.success(m.partnership_created());
		}
	});
	const { form, errors, message, submitting, enhance } = superform;

	const tutors = $derived(
		data.tutors.map(({ id, name, year, subjects }) => ({
			id,
			name,
			about: [tutorYearLabel(year), subjects.join(', ') || m.tutor_picker_no_subjects()].join(' · ')
		}))
	);

	const back = resolve('/(app)/admin/partnerships');
</script>

<svelte:head><title>{m.partnership_new()} · {m.app_name()}</title></svelte:head>

<div class="flex max-w-[720px] flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={back} label={m.nav_partnerships()} />
		<PageHeader title={m.partnership_new()} intro={m.partnership_new_intro()} />
	</div>

	<form method="POST" action="?/create" novalidate class="flex flex-col gap-5" use:enhance>
		{#if $message === 'changed'}
			<Alert tone="error" title={m.form_changed()} />
		{/if}

		<Card.Root>
			<Card.Header><Card.Title>{m.partnership_new_who()}</Card.Title></Card.Header>
			<Card.Content class="gap-5">
				<StudentPicker
					students={data.students}
					newStudent={data.studentForm}
					bind:value={$form.student_id}
					error={errorText($errors.student_id)}
				/>
				<Picker
					id="tutor"
					name="member_id"
					label={m.tutor_picker_label()}
					title={m.tutor_picker_title()}
					searchLabel={m.tutor_picker_search()}
					items={tutors}
					bind:value={$form.member_id}
					error={errorText($errors.member_id)}
				/>
			</Card.Content>
		</Card.Root>

		<SubjectRows {superform} subjects={data.subjects} />

		<Card.Root>
			<Card.Header><Card.Title>{m.partnership_new_for_tutor()}</Card.Title></Card.Header>
			<Card.Content>
				<MemberMessageField
					bind:value={$form.member_message}
					hint={m.member_message_hint_accept()}
					error={$errors.member_message}
				/>
			</Card.Content>
		</Card.Root>

		<div class="flex flex-wrap items-center gap-3 max-desktop:*:w-full">
			<Button type="submit" disabled={$submitting}>
				{$submitting ? m.sending() : m.partnership_create()}
			</Button>
			<Button variant="ghost" href={back}>{m.cancel()}</Button>
		</div>
	</form>
</div>
