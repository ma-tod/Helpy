<script lang="ts">
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import { resolve } from '$app/paths';
	import BackLink from '#lib/components/back-link.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import Timeline from '#lib/components/timeline.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { firstName, formatDate, formatPrice } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import EndPartnership from '#lib/partnerships/end-partnership.svelte';
	import { adminOrigins } from '#lib/partnerships/partnership-list.js';
	import DeletePartnership from './delete-partnership.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const p = $derived(data.partnership);
	const title = $derived(
		m.partnership_title({ student: firstName(p.student.name), member: firstName(p.member.name) })
	);
</script>

<svelte:head><title>{title} · {m.app_name()}</title></svelte:head>

{#snippet actions()}
	<Button variant="outline" href={resolve('/(app)/admin/partnerships/[id]/edit', { id: p.id })}>
		<PencilIcon />{m.edit()}
	</Button>
	{#if p.active}
		<EndPartnership data={data.endForm}>
			{#snippet text()}
				{m.partnership_end_text_admin()}
				{#if p.requestId}{m.partnership_end_text_request()}{/if}
			{/snippet}
		</EndPartnership>
	{/if}
	<DeletePartnership active={p.active} />
{/snippet}

{#snippet fact(label: string, value: string)}
	<div class="flex min-w-0 flex-col gap-0.5">
		<dt class="text-[15px] text-muted-foreground">{label}</dt>
		<dd class="font-bold break-words">{value}</dd>
	</div>
{/snippet}

{#snippet mail(email: string | null)}
	{#if email}
		<a href="mailto:{email}" class="break-all text-info underline underline-offset-4">{email}</a>
	{:else}
		<span class="text-muted-foreground">{m.partnership_no_email()}</span>
	{/if}
{/snippet}

{#snippet person(label: string, account: typeof p.tutor)}
	<div class="flex min-w-0 flex-col gap-0.5">
		<dt class="text-[15px] text-muted-foreground">{label}</dt>
		<dd class="flex flex-col gap-0.5">
			{#if account.list}
				<a
					class="font-bold break-words underline"
					href={resolve('/(app)/admin/[list]/[id]', { list: account.list, id: account.id })}
				>
					{account.name}
				</a>
				{@render mail(account.email)}
			{:else}
				<span class="font-bold break-words">{account.name}</span>
				<span class="text-muted-foreground">{m.requests_owner_deleted()}</span>
			{/if}
		</dd>
	</div>
{/snippet}

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={resolve('/(app)/admin/partnerships')} label={m.nav_partnerships()} />
		<PageHeader {title} {actions} />
	</div>

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_340px]">
		<div class="flex min-w-0 flex-col gap-5">
			<Card.Root>
				<Card.Content class="gap-5">
					<div><StatusBadge status={p.active ? 'active' : 'ended'} /></div>
					<SubjectHoursList subjects={p.subjects} ended={!p.active} />
					<dl
						class="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-4 border-t pt-5"
					>
						{@render fact(
							m.partnership_price(),
							p.price ? m.price_per_hour({ price: formatPrice(p.price) }) : '–'
						)}
						<div class="flex min-w-0 flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.partnership_origin()}</dt>
							<dd class="font-bold">
								{#if p.requestId && data.requestExists}
									<a
										class="underline"
										href={resolve('/(app)/admin/requests/[id]', { id: p.requestId })}
									>
										{adminOrigins[p.origin]()}
									</a>
								{:else}
									{adminOrigins[p.origin]()}
								{/if}
							</dd>
						</div>
						{@render fact(m.partnership_start(), formatDate(p.createdAt))}
						{#if p.endedAt}
							{@render fact(m.partnership_end_date(), formatDate(p.endedAt))}
						{/if}
					</dl>
					{#if p.endReason}
						<div class="flex flex-col gap-1 rounded-xl bg-muted px-4 py-3">
							<span class="text-[15px] text-muted-foreground">
								{m.partnership_end_reason_shown()}
							</span>
							<p class="text-pretty break-words whitespace-pre-line">{p.endReason}</p>
						</div>
					{/if}
				</Card.Content>
			</Card.Root>

			<Card.Root>
				<Card.Header><Card.Title>{m.partnership_contact()}</Card.Title></Card.Header>
				<Card.Content>
					<dl class="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-5">
						<div class="flex min-w-0 flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">
								{m.partnership_student_label({ year: p.student.year })}
							</dt>
							<dd class="flex flex-col gap-0.5">
								<a
									class="font-bold break-words underline"
									href={resolve('/(app)/admin/students/[id]', { id: p.studentId })}
								>
									{p.student.name}
								</a>
								{@render mail(p.student.email)}
							</dd>
						</div>
						{@render person(m.partnership_tutor(), p.tutor)}
						{@render person(m.partnership_student_owner(), p.owner)}
					</dl>
				</Card.Content>
			</Card.Root>
		</div>

		<div class="flex min-w-0 flex-col gap-5">
			<Card.Root size="sm">
				<Card.Header><Card.Title>{m.account_notes()}</Card.Title></Card.Header>
				<Card.Content>
					<p class="break-words whitespace-pre-line">{data.notes || '–'}</p>
				</Card.Content>
			</Card.Root>
			<Timeline entries={data.timeline} />
		</div>
	</div>
</div>
