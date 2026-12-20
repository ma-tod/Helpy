<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import Alert from '#lib/components/alert.svelte';
	import BackLink from '#lib/components/back-link.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import RequestFields from '#lib/requests/request-fields.svelte';
	import StudentPicker from '#lib/students/student-picker.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const superform = superForm(data.form, {
		dataType: 'form',
		onResult({ result }) {
			if (result.type === 'redirect') toast.success(m.request_created());
		}
	});
	const { form, errors, message, submitting, enhance } = superform;

	const back = resolve('/(app)/admin/requests');
</script>

<svelte:head><title>{m.request_new()} · {m.app_name()}</title></svelte:head>

<div class="flex max-w-[720px] flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={back} label={m.nav_requests()} />
		<PageHeader title={m.request_new()} intro={m.request_new_intro()} />
	</div>

	<form method="POST" action="?/create" novalidate class="flex flex-col gap-5" use:enhance>
		{#if $message === 'changed'}
			<Alert tone="error" title={m.form_changed()} />
		{/if}

		<Card.Root>
			<Card.Header><Card.Title>{m.request_for_whom()}</Card.Title></Card.Header>
			<Card.Content>
				<StudentPicker
					students={data.students}
					newStudent={data.studentForm}
					bind:value={$form.student_id}
					error={errorText($errors.student_id)}
				/>
			</Card.Content>
		</Card.Root>

		<RequestFields {superform} subjects={data.subjects} />

		<div class="flex flex-wrap items-center gap-3 max-desktop:*:w-full">
			<Button type="submit" disabled={$submitting}>
				{$submitting ? m.sending() : m.request_create()}
			</Button>
			<Button variant="ghost" href={back}>{m.cancel()}</Button>
		</div>
	</form>
</div>
