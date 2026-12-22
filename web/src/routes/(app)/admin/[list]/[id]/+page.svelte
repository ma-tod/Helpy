<script lang="ts">
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import { resolve } from '$app/paths';
	import { approvalStatus } from '#lib/account/account-list.js';
	import BackLink from '#lib/components/back-link.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatDate, formatDateTime, formatPrice } from '#lib/format.js';
	import { genderLabels } from '#lib/forms.js';
	import { roleLabel } from '#lib/navigation.js';
	import { m } from '#lib/paraglide/messages.js';
	import { tutorYearLabel } from '#lib/years.js';
	import DeleteAccount from './delete-account.svelte';
	import Decision from './decision.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const p = $derived(data.person);
	const isTutor = $derived(p.role === 'member');

	const facts = $derived([
		{ label: m.accounts_role(), value: roleLabel[p.role]() },
		{
			label: m.profile_email(),
			value: p.emailConfirmed ? p.email : `${p.email} (${m.account_email_unconfirmed()})`
		},
		{ label: m.field_gender(), value: genderLabels[p.gender]() },
		...(isTutor ? [{ label: m.field_year(), value: tutorYearLabel(p.year) }] : []),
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

{#snippet actions()}
	<Button
		variant="outline"
		href={resolve('/(app)/admin/[list]/[id]/edit', { list: data.list, id: p.id })}
	>
		<PencilIcon />{m.edit()}
	</Button>
	{#if !data.isSelf}
		<DeleteAccount name={p.name} {isTutor} students={data.students} />
	{/if}
{/snippet}

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		{#if data.list === 'tutors'}
			<BackLink href={resolve('/(app)/admin/tutors')} label={m.nav_tutors()} />
		{:else}
			<BackLink href={resolve('/(app)/admin/accounts')} label={m.nav_accounts()} />
		{/if}
		<PageHeader title={p.name} {actions} />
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
			<Card.Header><Card.Title>{m.account_notes()}</Card.Title></Card.Header>
			<Card.Content>
				<p class="break-words whitespace-pre-line">{p.notes || '–'}</p>
			</Card.Content>
		</Card.Root>
	</div>
</div>
