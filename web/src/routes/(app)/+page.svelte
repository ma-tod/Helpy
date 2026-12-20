<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import MemberOverview from './member-overview.svelte';
	import ParentOverview from './parent-overview.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.nav_overview()} · {m.app_name()}</title></svelte:head>

{#if data.parent}
	<ParentOverview name={data.account.name} {...data.parent} />
{:else if data.member}
	<MemberOverview name={data.account.name} {...data.member} />
{/if}
