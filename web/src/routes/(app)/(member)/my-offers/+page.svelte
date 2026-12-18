<script lang="ts">
	import { resolve } from '$app/paths';
	import EmptyState from '#lib/components/empty-state.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import TabLinks from '#lib/components/tab-links.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import MyOfferCard from './my-offer-card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const base = resolve('/(app)/(member)/my-offers');
	const tabs = $derived([
		{
			href: base,
			label: m.my_offers_tab_all({ count: data.counts.all }),
			active: data.tab === 'all'
		},
		{
			href: `${base}?tab=running`,
			label: m.my_offers_tab_running({ count: data.counts.running }),
			active: data.tab === 'running'
		},
		{
			href: `${base}?tab=done`,
			label: m.my_offers_tab_done({ count: data.counts.done }),
			active: data.tab === 'done'
		}
	]);
</script>

<svelte:head><title>{m.nav_my_offers()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-6 desktop:gap-7">
	<PageHeader title={m.nav_my_offers()} />

	{#if data.counts.all === 0}
		<EmptyState title={m.my_offers_empty_title()} text={m.my_offers_empty_text()}>
			{#snippet action()}
				<Button href={resolve('/(app)/(member)/find-requests')}>{m.nav_find_requests()}</Button>
			{/snippet}
		</EmptyState>
	{:else}
		<TabLinks label={m.my_offers_tabs()} {tabs} />
		{#if data.offers.length === 0}
			<p class="text-muted-foreground">{m.my_offers_none_here()}</p>
		{:else}
			<div class="grid grid-cols-[repeat(auto-fit,minmax(min(400px,100%),1fr))] gap-5">
				{#each data.offers as offer (offer.id)}
					<MyOfferCard {offer} />
				{/each}
			</div>
		{/if}
	{/if}
</div>
