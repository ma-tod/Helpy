<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import { approvalStatus } from '#lib/account/account-list.js';
	import BackLink from '#lib/components/back-link.svelte';
	import Field from '#lib/components/field.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { formatDate, formatDateTime, formatPrice } from '#lib/format.js';
	import { ADMIN_NOTES_MAX, errorText, genderLabels } from '#lib/forms.js';
	import { roleLabel } from '#lib/navigation.js';
	import { m } from '#lib/paraglide/messages.js';
	import Decision from './decision.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const p = $derived(data.person);
	const isTutor = $derived(p.role === 'member');

	// svelte-ignore state_referenced_locally
	const { form, errors, submitting, enhance } = superForm(data.notesForm, {
		resetForm: false,
		onUpdated({ form }) {
			if (form.message === 'saved') toast.success(m.request_saved());
		}
	});

	const facts = $derived([
		{ label: m.accounts_role(), value: roleLabel[p.role]() },
		{ label: m.profile_email(), value: p.email },
		{ label: m.field_gender(), value: genderLabels[p.gender]() },
		...(p.year !== null ? [{ label: m.field_year(), value: m.year_option({ year: p.year }) }] : []),
		...(p.subjects ? [{ label: m.nav_subjects(), value: p.subjects.join(', ') || '–' }] : []),
		...(isTutor ? [{ label: m.account_price(), value: p.price ? formatPrice(p.price) : '–' }] : []),
		{ label: m.account_registered(), value: formatDate(p.createdAt) },
		...(p.lastOnline
			? [{ label: m.profile_last_online(), value: formatDateTime(p.lastOnline) }]
			: []),
		{ label: m.account_tos(), value: p.tosAgreed ? m.account_tos_yes() : m.account_tos_no() }
	]);
	const texts = $derived([
		...(isTutor ? [{ label: m.account_application(), value: p.application }] : []),
		{ label: m.account_bio(), value: p.bio },
		...(p.role !== 'admin' ? [{ label: m.account_school_info(), value: p.schoolInfo }] : [])
	]);
</script>

<svelte:head><title>{p.name} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		{#if data.list === 'tutors'}
			<BackLink href={resolve('/(app)/admin/tutors')} label={m.nav_tutors()} />
		{:else}
			<BackLink href={resolve('/(app)/admin/accounts')} label={m.nav_accounts()} />
		{/if}
		<PageHeader title={p.name} />
	</div>

	<Decision person={p} />

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_340px]">
		<Card.Root>
			<Card.Header class="flex flex-row flex-wrap items-center justify-between gap-3">
				<Card.Title>{m.account_details()}</Card.Title>
				<StatusBadge status={approvalStatus[p.approval]} />
			</Card.Header>
			<Card.Content class="gap-5">
				<dl class="grid gap-x-6 gap-y-4 desktop:grid-cols-2">
					{#each facts as fact (fact.label)}
						<div class="flex min-w-0 flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{fact.label}</dt>
							<dd class="font-bold break-words">{fact.value}</dd>
						</div>
					{/each}
				</dl>
				<dl class="flex flex-col gap-4 border-t pt-5">
					{#each texts as text (text.label)}
						<div class="flex flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{text.label}</dt>
							<dd class="break-words whitespace-pre-line">{text.value || '–'}</dd>
						</div>
					{/each}
				</dl>
			</Card.Content>
		</Card.Root>

		<Card.Root size="sm">
			<Card.Content>
				<form method="POST" action="?/notes" novalidate class="flex flex-col gap-4" use:enhance>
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
								rows={5}
								maxlength={ADMIN_NOTES_MAX}
								bind:value={$form.admin_notes}
							/>
						{/snippet}
					</Field>
					<Button
						type="submit"
						variant="outline"
						size="sm"
						class="self-start"
						disabled={$submitting}
					>
						{$submitting ? m.sending() : m.account_notes_save()}
					</Button>
				</form>
			</Card.Content>
		</Card.Root>
	</div>
</div>
