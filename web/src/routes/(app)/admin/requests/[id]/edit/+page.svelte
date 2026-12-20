<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import AdminNotesCard from '#lib/components/admin-notes-card.svelte';
	import Alert from '#lib/components/alert.svelte';
	import BackLink from '#lib/components/back-link.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { firstName } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import RequestFields from '#lib/requests/request-fields.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	const superform = superForm(data.form, {
		onResult({ result }) {
			if (result.type === 'redirect') toast.success(m.request_saved());
		}
	});
	const { form, errors, message, submitting, enhance } = superform;

	const back = $derived(resolve('/(app)/admin/requests/[id]', { id: data.id }));
</script>

<svelte:head><title>{m.request_edit_title()} · {m.app_name()}</title></svelte:head>

<div class="flex max-w-[720px] flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={back} label={m.request_title({ name: firstName(data.studentName) })} />
		<PageHeader
			title={m.request_edit_title()}
			intro={data.closed ? m.request_edit_closed() : data.studentName}
		/>
	</div>

	<form method="POST" novalidate class="flex flex-col gap-5" use:enhance>
		{#if $message === 'changed'}
			<Alert tone="error" title={m.form_changed()} />
		{:else if $message === 'closed'}
			<Alert tone="error" title={m.request_edit_closed_meanwhile()} />
		{/if}

		{#if !data.closed}
			{#if data.runningOffers > 0}
				<Alert title={m.request_edit_offers({ count: data.runningOffers })}>
					{m.request_edit_offers_text()}
				</Alert>
			{/if}
			<RequestFields {superform} subjects={data.subjects} />
		{/if}

		<AdminNotesCard bind:value={$form.admin_notes} errors={$errors.admin_notes} />

		<div class="flex flex-wrap items-center gap-3 max-desktop:*:w-full">
			<Button type="submit" disabled={$submitting}>
				{$submitting ? m.sending() : m.save_changes()}
			</Button>
			<Button variant="ghost" href={back}>{m.cancel()}</Button>
		</div>
	</form>
</div>
