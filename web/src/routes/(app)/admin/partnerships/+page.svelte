<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ListFilter from '#lib/components/list-filter.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import { formatDate } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		PARTNERSHIP_TABS,
		partnershipList,
		type PartnershipRow,
		type PartnershipStatus
	} from '#lib/partnerships/partnership-list.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const tabLabel: Record<PartnershipStatus, (inputs: { count: number }) => string> = {
		active: m.partnerships_tab_active,
		ended: m.partnerships_tab_ended
	};
	const origins: Record<PartnershipRow['origin'], () => string> = {
		offer: m.partnerships_origin_offer,
		direct: m.partnerships_origin_direct,
		draft: m.partnerships_origin_draft
	};

	let search = $state(page.url.searchParams.get('q') ?? '');
	const tab = $derived(
		PARTNERSHIP_TABS.find((t) => t === page.url.searchParams.get('status')) ?? 'active'
	);
	const list = $derived(partnershipList(data.partnerships, search, tab));
</script>

<svelte:head><title>{m.nav_partnerships()} · {m.app_name()}</title></svelte:head>

{#snippet student(partnership: PartnershipRow)}
	<strong class="block break-words">{partnership.student}</strong>
	<span class="block break-words text-muted-foreground">
		{m.year_option({ year: partnership.year })} · {partnership.owner}
	</span>
{/snippet}

{#snippet subjects(partnership: PartnershipRow)}
	<SubjectHoursList
		subjects={partnership.subjects}
		ended={partnership.status === 'ended'}
		detail={(hours: string) => m.hours_short({ hours })}
	/>
{/snippet}

<div class="flex flex-col gap-6 desktop:gap-7">
	<PageHeader title={m.nav_partnerships()} />

	<ListFilter
		base={resolve('/(app)/admin/partnerships')}
		tabs={PARTNERSHIP_TABS.map((t) => ({
			key: t,
			label: tabLabel[t]({ count: list.counts[t] }),
			status: t
		}))}
		{tab}
		bind:search
		tabsLabel={m.partnerships_tabs()}
		searchLabel={m.offers_search()}
	/>

	{#if list.partnerships.length === 0}
		<p class="text-muted-foreground">{m.partnerships_none_here()}</p>
	{:else}
		<div class="rounded-2xl border bg-card max-xl:hidden">
			<table class="w-full text-left">
				<thead class="text-[15px] text-muted-foreground">
					<tr>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.requests_student()}</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.partnership_tutor()}</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.nav_subjects()}</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.partnership_origin()}</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.partnership_start()}</th>
						{#if tab === 'ended'}
							<th scope="col" class="px-4 py-3.5 font-semibold">{m.partnership_end_date()}</th>
						{/if}
					</tr>
				</thead>
				<tbody>
					{#each list.partnerships as partnership (partnership.id)}
						<tr class="border-t">
							<th scope="row" class="px-4 py-3 font-normal">{@render student(partnership)}</th>
							<td class="px-4 py-3 break-words">{partnership.member}</td>
							<td class="px-4 py-3">{@render subjects(partnership)}</td>
							<td class="px-4 py-3">{origins[partnership.origin]()}</td>
							<td class="px-4 py-3 whitespace-nowrap">{formatDate(partnership.createdAt)}</td>
							{#if partnership.endedAt}
								<td class="px-4 py-3 whitespace-nowrap">{formatDate(partnership.endedAt)}</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<ul class="flex flex-col gap-3 xl:hidden">
			{#each list.partnerships as partnership (partnership.id)}
				<li class="rounded-2xl border bg-card p-4">
					{@render student(partnership)}
					<div class="mt-3">{@render subjects(partnership)}</div>
					<dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
						<dt class="text-muted-foreground">{m.partnership_tutor()}</dt>
						<dd class="min-w-0 break-words">{partnership.member}</dd>
						<dt class="text-muted-foreground">{m.partnership_origin()}</dt>
						<dd>{origins[partnership.origin]()}</dd>
						<dt class="text-muted-foreground">{m.partnership_start()}</dt>
						<dd>{formatDate(partnership.createdAt)}</dd>
						{#if partnership.endedAt}
							<dt class="text-muted-foreground">{m.partnership_end_date()}</dt>
							<dd>{formatDate(partnership.endedAt)}</dd>
						{/if}
					</dl>
				</li>
			{/each}
		</ul>
	{/if}
</div>
