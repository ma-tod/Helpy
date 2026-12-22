<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { resolve } from '$app/paths';
	import OverviewCard from '#lib/components/overview/overview-card.svelte';
	import OverviewRow from '#lib/components/overview/overview-row.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { firstName, formatSubjectHours } from '#lib/format.js';
	import { roleLabel } from '#lib/navigation.js';
	import { m } from '#lib/paraglide/messages.js';
	import { tutorYearLabel } from '#lib/years.js';
	import MonthChart from './month-chart.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** The ones waiting longest; the rest is on the list. */
	const SHOWN = 3;

	const tasks = $derived(
		[
			{
				count: data.accounts.filter((a) => a.list === 'tutors').length,
				href: `${resolve('/(app)/admin/tutors')}?status=pending`,
				label: m.admin_task_tutors
			},
			{
				count: data.accounts.filter((a) => a.list === 'accounts').length,
				href: `${resolve('/(app)/admin/accounts')}?status=pending`,
				label: m.admin_task_accounts
			},
			{
				count: data.requests.length,
				href: `${resolve('/(app)/admin/requests')}?status=hidden`,
				label: m.admin_task_requests
			},
			{
				count: data.offers.length,
				href: resolve('/(app)/admin/offers'),
				label: m.admin_task_offers
			},
			{
				count: data.reports.length,
				href: resolve('/(app)/admin/reports'),
				label: m.admin_task_reports
			}
		].filter((t) => t.count > 0)
	);

	// Tutors and other accounts are two lists; "All" leads to the one most of them wait in.
	const accountsHref = $derived.by(() => {
		const tutors = data.accounts.filter((a) => a.list === 'tutors').length;
		const list =
			tutors > data.accounts.length - tutors
				? resolve('/(app)/admin/tutors')
				: resolve('/(app)/admin/accounts');
		return `${list}?status=pending`;
	});

	const latest = $derived(data.partnerships.latest);
</script>

<div class="flex flex-col gap-7">
	<PageHeader title={m.overview_title({ name: firstName(data.account.name) })} />

	<section
		class="flex flex-col gap-5 rounded-2xl bg-primary p-5 desktop:rounded-3xl desktop:p-7"
		aria-labelledby="tasks-title"
	>
		<h2 id="tasks-title" class="font-heading text-[21px] font-extrabold desktop:text-2xl">
			{m.admin_overview_waiting()}
		</h2>
		{#if tasks.length}
			<ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
				{#each tasks as task (task.href)}
					<li>
						<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved above -->
						<a
							href={task.href}
							class="flex h-full flex-col gap-1 rounded-xl bg-card p-4 text-foreground no-underline hover:bg-primary-soft hover:text-foreground"
						>
							<strong class="font-heading text-4xl leading-none">{task.count}</strong>
							<span class="flex items-end justify-between gap-2 font-semibold">
								{task.label({ count: task.count })}
								<ArrowRightIcon class="size-5 shrink-0" aria-hidden="true" />
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<p>{m.admin_overview_nothing()}</p>
		{/if}
	</section>

	<div class="grid gap-5 desktop:grid-cols-2">
		<OverviewCard title={m.admin_overview_approvals()} href={accountsHref}>
			{#if data.accounts.length}
				<ul>
					{#each data.accounts.slice(0, SHOWN) as account (account.id)}
						<OverviewRow
							href={resolve('/(app)/admin/[list]/[id]', { list: account.list, id: account.id })}
							title={account.name}
							text={account.role === 'member'
								? `${roleLabel[account.role]()}, ${tutorYearLabel(account.year)}`
								: roleLabel[account.role]()}
						/>
					{/each}
				</ul>
			{:else}
				<p class="text-muted-foreground">{m.admin_overview_none()}</p>
			{/if}
		</OverviewCard>

		<OverviewCard
			title={m.nav_requests()}
			href={`${resolve('/(app)/admin/requests')}?status=hidden`}
		>
			{#if data.requests.length}
				<ul>
					{#each data.requests.slice(0, SHOWN) as request (request.id)}
						<OverviewRow
							href={resolve('/(app)/admin/requests/[id]', { id: request.id })}
							title={request.student}
							text={formatSubjectHours(request.subjects)}
						/>
					{/each}
				</ul>
			{:else}
				<p class="text-muted-foreground">{m.admin_overview_none()}</p>
			{/if}
		</OverviewCard>

		<OverviewCard title={m.nav_offers()} href={resolve('/(app)/admin/offers')}>
			{#if data.offers.length}
				<ul>
					{#each data.offers.slice(0, SHOWN) as offer (offer.id)}
						<OverviewRow
							href={resolve('/(app)/admin/requests/[id]', { id: offer.requestId })}
							title={m.admin_overview_offer({ member: offer.member, student: offer.student })}
							text={formatSubjectHours(offer.subjects)}
						/>
					{/each}
				</ul>
			{:else}
				<p class="text-muted-foreground">{m.admin_overview_none()}</p>
			{/if}
		</OverviewCard>

		<OverviewCard title={m.nav_reports()} href={resolve('/(app)/admin/reports')}>
			{#if data.reports.length}
				<ul>
					{#each data.reports.slice(0, SHOWN) as report (report.id)}
						<OverviewRow
							href={resolve('/(app)/admin/reports')}
							title={report.member}
							text={`${report.student}, ${formatSubjectHours(report.subjects)}`}
						/>
					{/each}
				</ul>
			{:else}
				<p class="text-muted-foreground">{m.admin_overview_none()}</p>
			{/if}
		</OverviewCard>
	</div>

	<Card.Root size="sm">
		<Card.Content class="flex flex-row flex-wrap items-center justify-between gap-4">
			<div class="flex min-w-0 flex-col gap-0.5">
				<h2 class="font-heading text-lg font-bold">
					{m.admin_overview_active({ count: data.partnerships.active })}
				</h2>
				{#if latest}
					<p class="text-muted-foreground">
						{m.admin_overview_latest({
							student: latest.student,
							member: latest.member,
							subjects: formatSubjectHours(latest.subjects)
						})}
					</p>
				{/if}
			</div>
			<Button variant="outline" size="sm" href={resolve('/(app)/admin/partnerships')}>
				{m.view()}
			</Button>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>{m.admin_overview_activity()}</Card.Title>
			<Card.Description>{m.admin_overview_activity_hint()}</Card.Description>
		</Card.Header>
		<Card.Content class="grid gap-8 xl:grid-cols-2">
			<MonthChart
				title={m.chart_requests_offers()}
				months={data.months}
				series={[
					{ label: m.nav_requests(), values: data.activity.requests },
					{ label: m.nav_offers(), values: data.activity.offers }
				]}
			/>
			<MonthChart
				title={m.nav_partnerships()}
				months={data.months}
				series={[
					{ label: m.chart_started(), values: data.activity.started },
					{ label: m.chart_ended(), values: data.activity.ended }
				]}
			/>
		</Card.Content>
	</Card.Root>
</div>
