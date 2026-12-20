<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { resolve } from '$app/paths';
	import EmptyState from '#lib/components/empty-state.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import TabLinks from '#lib/components/tab-links.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import PartnershipCard from './partnership-card.svelte';
	import ReportCard from './report-card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const base = resolve('/(app)/partnerships');
	const tabs = $derived([
		{ href: base, label: m.status_active(), active: data.tab === 'active' },
		...(data.asTutor
			? [
					{
						href: `${base}?reported`,
						label: data.waitingReports
							? m.partnerships_reported_count({ count: data.waitingReports })
							: m.partnerships_reported(),
						active: data.tab === 'reported'
					}
				]
			: []),
		{ href: `${base}?ended`, label: m.status_ended(), active: data.tab === 'ended' }
	]);
</script>

<svelte:head><title>{m.nav_partnerships()} · {m.app_name()}</title></svelte:head>

{#snippet actions()}
	<Button href={resolve('/(app)/(member)/partnerships/report')}>
		<PlusIcon />{m.report_title()}
	</Button>
{/snippet}

<div class="flex flex-col gap-7">
	<PageHeader
		title={m.nav_partnerships()}
		intro={data.asTutor ? m.partnerships_intro_tutor() : undefined}
		actions={data.asTutor ? actions : undefined}
	/>

	<TabLinks label={m.nav_partnerships()} {tabs} />

	{#if data.tab === 'reported'}
		{#if data.reports.length === 0}
			<EmptyState title={m.reports_empty_title()} text={m.reports_empty_text()} />
		{:else}
			<div class="flex flex-col gap-5">
				{#each data.reports as report (report.id)}
					<ReportCard {report} />
				{/each}
			</div>
		{/if}
	{:else if data.partnerships.length === 0}
		{#if data.tab === 'ended'}
			<EmptyState
				title={m.partnerships_ended_empty_title()}
				text={m.partnerships_ended_empty_text()}
			/>
		{:else}
			<EmptyState
				title={m.partnerships_empty_title()}
				text={data.asTutor ? m.partnerships_empty_text_tutor() : m.partnerships_empty_text()}
			/>
		{/if}
	{:else}
		<div class="flex flex-col gap-5">
			{#each data.partnerships as partnership (partnership.id)}
				<PartnershipCard {partnership} asTutor={data.asTutor} />
			{/each}
		</div>
	{/if}
</div>
