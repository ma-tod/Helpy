<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ListFilter from '#lib/components/list-filter.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { formatDate } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		REQUEST_TABS,
		requestList,
		requestStatus,
		type RequestRow,
		type RequestTab
	} from '#lib/requests/request-list.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const tabLabel: Record<RequestTab, (inputs: { count: number }) => string> = {
		all: m.accounts_tab_all,
		hidden: m.requests_tab_hidden,
		open: m.requests_tab_open,
		closed: m.requests_tab_closed
	};

	let search = $state(page.url.searchParams.get('q') ?? '');
	const tab = $derived(
		REQUEST_TABS.find((t) => t === page.url.searchParams.get('status')) ?? 'all'
	);
	const list = $derived(requestList(data.requests, search, tab));
</script>

<svelte:head><title>{m.nav_requests()} · {m.app_name()}</title></svelte:head>

{#snippet actions()}
	<Button href={resolve('/(app)/admin/requests/new')}><PlusIcon />{m.request_new()}</Button>
{/snippet}

{#snippet student(request: RequestRow)}
	<!-- The name keeps room for the icon, which takes none itself: so it never wraps away from the name. -->
	<span class="block break-words">
		<strong class="pr-9">{request.student}</strong><span
			class="mr-1 -ml-7 inline-flex align-middle"
		>
			<StatusBadge status={requestStatus(request)} iconOnly />
		</span>
	</span>
	{#if request.year !== null}
		<span class="block text-muted-foreground">{m.year_option({ year: request.year })}</span>
	{/if}
{/snippet}

{#snippet open(request: RequestRow)}
	{@const hidden = request.state === 'hidden'}
	{@const label = hidden ? m.account_check() : m.account_open()}
	<Button
		variant={hidden ? 'default' : 'outline'}
		size="sm"
		href={resolve('/(app)/admin/requests/[id]', { id: request.id })}
		aria-label="{label}: {request.student}"
	>
		{label}
	</Button>
{/snippet}

{#snippet subjects(request: RequestRow)}
	<!-- Placed ones only get a check; the hours they had are all given away. -->
	<SubjectHoursList
		subjects={request.subjects}
		ended={request.state === 'closed'}
		done={request.placed}
		detail={(hours: string) => (request.placed ? '' : m.hours_short({ hours }))}
	/>
{/snippet}

<div class="flex flex-col gap-6 desktop:gap-7">
	<PageHeader title={m.nav_requests()} {actions} />

	<ListFilter
		base={resolve('/(app)/admin/requests')}
		tabs={REQUEST_TABS.map((t) => ({
			key: t,
			label: tabLabel[t]({ count: list.counts[t] }),
			status: t === 'all' ? undefined : t
		}))}
		{tab}
		bind:search
		tabsLabel={m.requests_tabs()}
		searchLabel={m.requests_search()}
	/>

	{#if list.requests.length === 0}
		<p class="text-muted-foreground">{m.requests_none_here()}</p>
	{:else}
		<div class="rounded-2xl border bg-card max-xl:hidden">
			<table class="w-full text-left">
				<thead class="text-[15px] text-muted-foreground">
					<tr>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.requests_student()}</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.requests_owner()}</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.nav_subjects()}</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.overview_running_offers()}</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.requests_created()}</th>
						<th scope="col"><span class="sr-only">{m.account_open()}</span></th>
					</tr>
				</thead>
				<tbody>
					{#each list.requests as request (request.id)}
						<tr class="border-t">
							<th scope="row" class="px-4 py-3 font-normal">{@render student(request)}</th>
							<td class="px-4 py-3 break-words">
								{request.owner ?? m.requests_owner_deleted()}
							</td>
							<td class="px-4 py-3">{@render subjects(request)}</td>
							<td class="px-4 py-3">{request.offers}</td>
							<td class="px-4 py-3 whitespace-nowrap">{formatDate(request.createdAt)}</td>
							<td class="py-3 pr-4 text-right">{@render open(request)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<ul class="flex flex-col gap-3 xl:hidden">
			{#each list.requests as request (request.id)}
				<li class="rounded-2xl border bg-card p-4">
					{@render student(request)}
					<div class="mt-3">{@render subjects(request)}</div>
					<dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
						<dt class="text-muted-foreground">{m.requests_owner()}</dt>
						<dd class="min-w-0 break-words">{request.owner ?? m.requests_owner_deleted()}</dd>
						<dt class="text-muted-foreground">{m.overview_running_offers()}</dt>
						<dd>{request.offers}</dd>
						<dt class="text-muted-foreground">{m.requests_created()}</dt>
						<dd>{formatDate(request.createdAt)}</dd>
					</dl>
					<div class="mt-4">{@render open(request)}</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>
