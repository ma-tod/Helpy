<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import AdminNotesCard from '#lib/components/admin-notes-card.svelte';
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
			if (result.type === 'redirect') toast.success(m.request_saved());
		}
	});
	const { form, errors, submitting, enhance } = superform;

	const back = $derived(resolve('/(app)/admin/students/[id]', { id: data.id }));
</script>

<svelte:head><title>{m.students_edit()} · {m.app_name()}</title></svelte:head>

<div class="flex max-w-[720px] flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={back} label={data.name} />
		<PageHeader title={m.students_edit()} />
	</div>

	<form method="POST" novalidate class="flex flex-col gap-5" use:enhance>
		<Card.Root>
			<Card.Content class="gap-5"><StudentFields {superform} /></Card.Content>
		</Card.Root>

		<AdminNotesCard bind:value={$form.admin_notes} errors={$errors.admin_notes} />

		<div class="flex flex-wrap items-center gap-3 max-desktop:*:w-full">
			<Button type="submit" disabled={$submitting}>
				{$submitting ? m.sending() : m.save_changes()}
			</Button>
			<Button variant="ghost" href={back}>{m.cancel()}</Button>
		</div>
	</form>
</div>
