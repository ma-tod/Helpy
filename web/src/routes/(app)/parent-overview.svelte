<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/avatar.svelte';
	import HoursBlocks from '#lib/components/hours-blocks.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { firstName, formatDate, formatHours, formatList, formatPrice } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { ForwardedOffer } from '#lib/offers/forwarded.server.js';
	import type { PartnershipView } from '#lib/partnerships/partnership-view.js';
	import OverviewCard from '#lib/components/overview/overview-card.svelte';
	import OverviewRow from '#lib/components/overview/overview-row.svelte';

	type Subjects = { label: string; hours: number }[];

	/** Start page of parents and teachers: offers to decide on first, then requests, students, partnerships. */
	let {
		name,
		offers,
		openRequests,
		students,
		partnerships
	}: {
		name: string;
		offers: ForwardedOffer[];
		openRequests: { id: string; student: string; subjects: Subjects }[];
		students: { id: string; name: string; year: number }[];
		partnerships: PartnershipView[];
	} = $props();

	/** "Maths 2 h, German 1 h" */
	const subjectHours = (subjects: Subjects) =>
		subjects.map((s) => `${s.label} ${m.hours_short({ hours: formatHours(s.hours) })}`).join(', ');
	const totalHours = (subjects: Subjects) => subjects.reduce((sum, s) => sum + s.hours, 0);

	function offerLine(offer: ForwardedOffer) {
		const parts = [
			m.overview_subjects_for({
				subjects: formatList(offer.subjects.map((s) => s.label)),
				student: firstName(offer.student)
			}),
			m.hours_per_week({ hours: formatHours(totalHours(offer.subjects)) })
		];
		if (offer.price !== null) parts.push(m.price_per_hour({ price: formatPrice(offer.price) }));
		return parts.join(' · ');
	}
</script>

{#snippet newRequest()}
	<Button href={resolve('/(app)/(parent)/requests/new')}>
		<PlusIcon />{m.request_new_title()}
	</Button>
{/snippet}

<div class="flex flex-col gap-7">
	<PageHeader title={m.overview_title({ name: firstName(name) })} actions={newRequest} />

	{#if offers.length}
		<section
			class="flex flex-col gap-5 rounded-2xl bg-primary p-5 desktop:rounded-3xl desktop:p-7"
			aria-labelledby="offers-title"
		>
			<div class="flex flex-col gap-1">
				<h2 id="offers-title" class="font-heading text-[21px] font-extrabold desktop:text-2xl">
					{m.request_offers_waiting({ count: offers.length })}
				</h2>
				<p>{m.overview_offers_text()}</p>
			</div>
			<ul class="flex flex-col gap-2.5">
				{#each offers as offer (offer.id)}
					<li
						class="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-card p-4 desktop:flex-nowrap desktop:px-5"
					>
						<div class="flex min-w-0 flex-1 basis-60 items-center gap-4">
							<Avatar name={offer.member.name} />
							<div class="min-w-0">
								<strong class="block">{offer.member.name}</strong>
								<span class="text-pretty text-muted-foreground">{offerLine(offer)}</span>
							</div>
						</div>
						<Button
							variant="dark"
							size="sm"
							href={resolve('/(app)/(parent)/offers')}
							aria-label="{m.view()}: {offer.member.name}"
							class="max-desktop:ml-14"
						>
							{m.view()}
						</Button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<div class="grid gap-5 desktop:grid-cols-2">
		<OverviewCard title={m.overview_open_requests()} href={resolve('/(app)/(parent)/requests')}>
			{#if openRequests.length}
				<ul class="flex flex-col">
					{#each openRequests as request (request.id)}
						<OverviewRow
							href={resolve('/(app)/(parent)/requests/[id]', { id: request.id })}
							title={request.student}
							text={subjectHours(request.subjects)}
						>
							{#snippet aside()}<HoursBlocks hours={totalHours(request.subjects)} />{/snippet}
						</OverviewRow>
					{/each}
				</ul>
			{:else}
				<p class="text-muted-foreground">{m.overview_no_open_requests()}</p>
			{/if}
		</OverviewCard>

		<OverviewCard title={m.nav_my_students()} href={resolve('/(app)/(parent)/students')}>
			{#if students.length}
				<ul class="flex flex-col">
					{#each students as student (student.id)}
						<OverviewRow
							href={resolve('/(app)/(parent)/students')}
							title={student.name}
							text={m.year_option({ year: student.year })}
						/>
					{/each}
				</ul>
			{:else}
				<p class="text-muted-foreground">{m.overview_no_students()}</p>
			{/if}
		</OverviewCard>
	</div>

	<OverviewCard title={m.overview_active_partnerships()} href={resolve('/(app)/partnerships')}>
		{#if partnerships.length}
			<ul class="flex flex-col">
				{#each partnerships as p (p.id)}
					<OverviewRow
						href={resolve('/(app)/partnerships/[id]', { id: p.id })}
						title={m.overview_learns_with({
							student: firstName(p.student.name),
							member: p.member.name
						})}
						text="{subjectHours(p.subjects)}, {m.overview_since({ date: formatDate(p.createdAt) })}"
					>
						{#snippet aside()}<StatusBadge status="active" />{/snippet}
					</OverviewRow>
				{/each}
			</ul>
		{:else}
			<p class="text-muted-foreground">{m.overview_no_partnerships()}</p>
		{/if}
	</OverviewCard>
</div>
