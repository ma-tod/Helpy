<script lang="ts">
	import { resolve } from '$app/paths';
	import OverviewCard from '#lib/components/overview/overview-card.svelte';
	import OverviewRow from '#lib/components/overview/overview-row.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { firstName, formatDate, formatPrice, formatSubjectHours } from '#lib/format.js';
	import { offerStatus, type MyOffer } from '#lib/offers/my-offer.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PartnershipView } from '#lib/partnerships/partnership-view.js';
	import { reportStatus, type Report } from '#lib/partnerships/report.js';
	import type { OpenRequest } from '#lib/requests/open-requests.js';
	import { studentLine } from '#lib/requests/request-student.js';

	/** Start page of tutors: requests in their subjects first, then running offers, partnerships, reports. */
	let {
		name,
		hasSubjects,
		matching,
		others,
		offers,
		partnerships,
		reports
	}: {
		name: string;
		/** Without subjects in the profile nothing can match. */
		hasSubjects: boolean;
		matching: OpenRequest[];
		/** Open requests in none of the tutor's subjects. */
		others: number;
		offers: MyOffer[];
		partnerships: PartnershipView[];
		reports: Report[];
	} = $props();

	/** The newest ones; the rest is on "Find requests". */
	const SHOWN = 3;

	const highlight = $derived(matching.length > 0);

	function offerLine(offer: MyOffer) {
		const sent = m.report_sent_on({ date: formatDate(offer.createdAt) });
		return offer.price
			? `${m.price_per_hour({ price: formatPrice(offer.price) })} · ${sent}`
			: sent;
	}
</script>

<div class="flex flex-col gap-7">
	<PageHeader title={m.overview_title({ name: firstName(name) })} />

	<section
		class={[
			'flex flex-col gap-5 rounded-2xl p-5 desktop:rounded-3xl desktop:p-7',
			highlight ? 'bg-primary' : 'border bg-card'
		]}
		aria-labelledby="requests-title"
	>
		<div class="flex flex-wrap items-center justify-between gap-x-5 gap-y-4">
			<div class="flex min-w-0 flex-col gap-1">
				<h2 id="requests-title" class="font-heading text-[21px] font-extrabold desktop:text-2xl">
					{m.overview_matching_requests({ count: matching.length })}
				</h2>
				{#if others}
					<p>{m.overview_other_requests({ count: others })}</p>
				{/if}
				{#if !hasSubjects}
					<p>
						{m.overview_no_subjects()}
						<a href={resolve('/(app)/profile')} class="underline underline-offset-4">
							{m.overview_add_subjects()}
						</a>
					</p>
				{/if}
			</div>
			<Button
				variant={highlight ? 'dark' : 'outline'}
				size="sm"
				href={resolve('/(app)/(member)/find-requests')}
			>
				{m.overview_all_requests()}
			</Button>
		</div>
		{#if highlight}
			<ul class="grid gap-3 desktop:grid-cols-3">
				{#each matching.slice(0, SHOWN) as request (request.id)}
					<li class="flex min-w-0 flex-col items-start gap-4 rounded-2xl bg-card p-[18px]">
						{#if request.student}
							<p class="font-semibold">{studentLine(request.student)}</p>
						{/if}
						<SubjectHoursList
							subjects={request.subjects}
							detail={(hours: string) => m.find_hours_open({ hours })}
						/>
						{#if request.info}
							<p class="line-clamp-3 text-pretty break-words text-muted-foreground">
								{request.info}
							</p>
						{/if}
						<Button
							variant="dark"
							size="sm"
							class="mt-auto"
							href={resolve('/(app)/(member)/find-requests/[id]/offer', { id: request.id })}
							aria-label="{m.find_make_offer()}: {request.subjects.map((s) => s.label).join(', ')}"
						>
							{m.find_make_offer()}
						</Button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<div class="grid gap-5 desktop:grid-cols-2">
		<OverviewCard title={m.overview_running_offers()} href={resolve('/(app)/(member)/my-offers')}>
			{#if offers.length}
				<ul class="flex flex-col">
					{#each offers as offer (offer.id)}
						<OverviewRow
							href={resolve('/(app)/(member)/my-offers/[id]', { id: offer.id })}
							title={formatSubjectHours(offer.subjects)}
							text={offerLine(offer)}
						>
							{#snippet aside()}<StatusBadge status={offerStatus(offer.status)} />{/snippet}
						</OverviewRow>
					{/each}
				</ul>
			{:else}
				<p class="text-muted-foreground">{m.overview_no_running_offers()}</p>
			{/if}
		</OverviewCard>

		<OverviewCard title={m.overview_active_partnerships()} href={resolve('/(app)/partnerships')}>
			{#if partnerships.length}
				<ul class="flex flex-col">
					{#each partnerships as p (p.id)}
						<OverviewRow
							href={resolve('/(app)/partnerships/[id]', { id: p.id })}
							title={p.student.name}
							text="{formatSubjectHours(p.subjects)}, {m.overview_since({
								date: formatDate(p.createdAt)
							})}"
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

	{#if reports.length}
		<OverviewCard
			title={m.overview_open_reports()}
			href="{resolve('/(app)/partnerships')}?reported"
		>
			<ul class="flex flex-col">
				{#each reports as report (report.id)}
					<OverviewRow
						href={resolve('/(app)/(member)/partnerships/reports/[id]', { id: report.id })}
						title={report.student.name}
						text="{m.year_option({ year: report.student.year })} · {formatSubjectHours(
							report.subjects
						)}"
					>
						{#snippet aside()}<StatusBadge status={reportStatus(report.status)} />{/snippet}
					</OverviewRow>
				{/each}
			</ul>
		</OverviewCard>
	{/if}
</div>
