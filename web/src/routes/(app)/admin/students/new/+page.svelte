<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import BackLink from '#lib/components/back-link.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import StudentFields from '#lib/students/student-fields.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const superform = superForm(data.form, {
		onResult({ result }) {
			if (result.type === 'redirect') toast.success(m.students_added({ name: $form.name }));
		}
	});
	const { form, submitting, enhance } = superform;

	const back = resolve('/(app)/admin/students');
</script>

<svelte:head><title>{m.students_add()} · {m.app_name()}</title></svelte:head>

<div class="flex max-w-[720px] flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={back} label={m.nav_students()} />
		<PageHeader title={m.students_add()} intro={m.student_picker_add_text()} />
	</div>

	<form method="POST" novalidate class="flex flex-col gap-5" use:enhance>
		<Card.Root>
			<Card.Content class="gap-5"><StudentFields {superform} /></Card.Content>
		</Card.Root>

		<div class="flex flex-wrap items-center gap-3 max-desktop:*:w-full">
			<Button type="submit" disabled={$submitting}>
				{$submitting ? m.sending() : m.students_add()}
			</Button>
			<Button variant="ghost" href={back}>{m.cancel()}</Button>
		</div>
	</form>
</div>
