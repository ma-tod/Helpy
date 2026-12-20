<script lang="ts">
	import { resolve } from '$app/paths';
	import EmptyState from '#lib/components/empty-state.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import OpenRequestCard from './open-request-card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const base = resolve('/(app)/(member)/find-requests');

	/** Link that switches one subject on or off and keeps the others. */
	function toggled(id: string) {
		const next = data.picked.includes(id)
			? data.picked.filter((p) => p !== id)
			: [...data.picked, id];
		const query = new URLSearchParams(next.map((p) => ['subject', p]));
		return next.length ? `${base}?${query}` : base;
	}

	const chips = $derived([
		{ id: '', href: base, label: m.find_all(), active: data.picked.length === 0 },
		...data.filters.map((f) => ({
			id: f.id,
			href: toggled(f.id),
			label: f.label,
			active: data.picked.includes(f.id)
		}))
	]);
</script>

<svelte:head><title>{m.find_title()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-6 desktop:gap-7">
	<PageHeader title={m.find_title()} intro={m.find_intro()} />

	{#if data.total === 0}
		<EmptyState title={m.find_empty_title()} text={m.find_empty_text()} />
	{:else}
		<div class="flex flex-col gap-4">
			<!-- eslint-disable svelte/no-navigation-without-resolve -- `base` is resolved above -->
			<nav aria-label={m.find_filter_label()} class="flex flex-wrap gap-2.5">
				{#each chips as chip (chip.id)}
					<a
						href={chip.href}
						aria-current={chip.active ? 'true' : undefined}
						class={[
							'inline-flex min-h-11 items-center rounded-xl border px-4 font-heading font-bold',
							chip.active
								? 'border-primary bg-primary text-primary-foreground hover:text-primary-foreground'
								: 'border-control-border bg-card text-foreground hover:text-foreground'
						]}
					>
						{chip.label}
					</a>
				{/each}
			</nav>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
			<p class="text-muted-foreground" aria-live="polite">
				{m.find_count({ count: data.requests.length })}
			</p>
		</div>
		<div class="grid gap-5 desktop:grid-cols-2 xl:grid-cols-3">
			{#each data.requests as request (request.id)}
				<OpenRequestCard {request} />
			{/each}
		</div>
	{/if}
</div>
