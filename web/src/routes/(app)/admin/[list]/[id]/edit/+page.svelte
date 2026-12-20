<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import ProfileFields from '#lib/account/profile-fields.svelte';
	import Alert from '#lib/components/alert.svelte';
	import BackLink from '#lib/components/back-link.svelte';
	import Field from '#lib/components/field.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { ADMIN_NOTES_MAX, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const superform = superForm(data.form, {
		dataType: 'form',
		onResult({ result }) {
			if (result.type === 'redirect') toast.success(m.request_saved());
		}
	});
	const { form, errors, message, submitting, enhance } = superform;
	const back = $derived(resolve('/(app)/admin/[list]/[id]', { list: data.list, id: data.id }));
</script>

<svelte:head><title>{m.account_edit()} · {m.app_name()}</title></svelte:head>

<div class="flex max-w-[820px] flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={back} label={data.name} />
		<PageHeader title={m.account_edit()} intro={m.account_edit_intro()} />
	</div>

	<form method="POST" novalidate class="flex flex-col gap-5" use:enhance>
		{#if $message === 'changed'}
			<Alert tone="error" title={m.form_changed()} />
		{/if}

		<Card.Root>
			<Card.Content class="grid gap-5 desktop:grid-cols-2">
				<ProfileFields {superform} {...data.options} subjectsLabel={m.nav_subjects()} />
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Content>
				<Field
					id="admin_notes"
					label={m.account_notes()}
					hint={m.account_notes_hint({ count: $form.admin_notes.length, max: ADMIN_NOTES_MAX })}
					error={errorText($errors.admin_notes)}
				>
					{#snippet children(props)}
						<Textarea
							{...props}
							name="admin_notes"
							maxlength={ADMIN_NOTES_MAX}
							bind:value={$form.admin_notes}
						/>
					{/snippet}
				</Field>
			</Card.Content>
		</Card.Root>

		<div class="flex flex-wrap items-center gap-3 max-desktop:*:w-full">
			<Button type="submit" disabled={$submitting}>
				{$submitting ? m.sending() : m.save_changes()}
			</Button>
			<Button variant="ghost" href={back}>{m.cancel()}</Button>
		</div>
	</form>
</div>
