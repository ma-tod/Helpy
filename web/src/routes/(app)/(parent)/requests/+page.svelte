<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { resolve } from '$app/paths';
	import EmptyState from '#lib/components/empty-state.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import RequestCard from './request-card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.nav_my_requests()} · {m.app_name()}</title></svelte:head>

{#snippet newRequest()}
	<Button href={resolve('/(app)/(parent)/requests/new')}>
		<PlusIcon />{m.request_new_title()}
	</Button>
{/snippet}

<div class="flex flex-col gap-7">
	{#if data.requests.length === 0}
		<PageHeader title={m.nav_my_requests()} />
		<EmptyState
			title={m.requests_empty_title()}
			text={m.requests_empty_text()}
			action={newRequest}
		/>
	{:else}
		<PageHeader title={m.nav_my_requests()} actions={newRequest} />
		<div class="grid grid-cols-[repeat(auto-fit,minmax(min(400px,100%),1fr))] gap-5">
			{#each data.requests as request (request.id)}
				<RequestCard {request} />
			{/each}
		</div>
	{/if}
</div>
