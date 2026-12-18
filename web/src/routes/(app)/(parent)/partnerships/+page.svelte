<script lang="ts">
	import { resolve } from '$app/paths';
	import EmptyState from '#lib/components/empty-state.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import TabLinks from '#lib/components/tab-links.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import PartnershipCard from './partnership-card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const base = resolve('/(app)/(parent)/partnerships');
</script>

<svelte:head><title>{m.nav_partnerships()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<PageHeader title={m.nav_partnerships()} />

	<TabLinks
		label={m.nav_partnerships()}
		tabs={[
			{ href: base, label: m.status_active(), active: !data.ended },
			{ href: `${base}?ended`, label: m.status_ended(), active: data.ended }
		]}
	/>

	{#if data.partnerships.length === 0}
		{#if data.ended}
			<EmptyState
				title={m.partnerships_ended_empty_title()}
				text={m.partnerships_ended_empty_text()}
			/>
		{:else}
			<EmptyState title={m.partnerships_empty_title()} text={m.partnerships_empty_text()} />
		{/if}
	{:else}
		<div class="flex flex-col gap-5">
			{#each data.partnerships as partnership (partnership.id)}
				<PartnershipCard {partnership} />
			{/each}
		</div>
	{/if}
</div>
