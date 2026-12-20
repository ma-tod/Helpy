<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ListFilter from '#lib/components/list-filter.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { formatSubjectHours } from '#lib/format.js';
	import OfferReview from '#lib/offers/offer-review.svelte';
	import {
		REVIEW_TABS,
		reviewList,
		reviewStatus,
		type ReviewRequest,
		type ReviewTab
	} from '#lib/offers/review.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const tabLabel: Record<ReviewTab, (inputs: { count: number }) => string> = {
		pending: m.offers_tab_pending,
		forwarded: m.offers_tab_forwarded,
		decided: m.offers_tab_decided
	};

	let search = $state(page.url.searchParams.get('q') ?? '');
	const tab = $derived(
		REVIEW_TABS.find((t) => t === page.url.searchParams.get('status')) ?? 'pending'
	);
	const list = $derived(reviewList(data.offers, data.requests, search, tab));
</script>

<svelte:head><title>{m.nav_offers()} · {m.app_name()}</title></svelte:head>

{#snippet heading(request: ReviewRequest)}
	<div class="min-w-0 break-words">
		<h2 class="font-heading text-xl leading-snug font-bold">
			<a
				class="text-foreground hover:underline"
				href={resolve('/(app)/admin/requests/[id]', { id: request.id })}
			>
				{m.offers_for({ name: request.student })}
			</a>
		</h2>
		<p class="text-muted-foreground">
			{request.closed
				? m.offers_request_closed()
				: m.offers_still_open({ subjects: formatSubjectHours(request.subjects) })}
		</p>
	</div>
{/snippet}

<div class="flex flex-col gap-6 desktop:gap-7">
	<PageHeader title={m.nav_offers()} />

	<ListFilter
		base={resolve('/(app)/admin/offers')}
		tabs={REVIEW_TABS.map((t) => ({
			key: t,
			label: tabLabel[t]({ count: list.counts[t] }),
			status: t === 'decided' ? undefined : reviewStatus(t)
		}))}
		{tab}
		bind:search
		tabsLabel={m.offers_tabs()}
		searchLabel={m.offers_search()}
	/>

	{#if list.groups.length === 0}
		<p class="text-muted-foreground">{m.offers_none_here()}</p>
	{/if}
	<OfferReview groups={list.groups} all={data.offers} {heading} />
</div>
