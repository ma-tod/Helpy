<script lang="ts">
	import StatusBadge from '#lib/components/status-badge.svelte';
	import type { StatusKey } from '#lib/status.js';

	/**
	 * Tabs as links (e.g. `?ended`), so they work without JS and the view can be shared.
	 * Pass `href` already resolved. `status` puts that status's icon in front, as a legend for the list below.
	 */
	let {
		label,
		tabs
	}: {
		label: string;
		tabs: { href: string; label: string; active: boolean; status?: StatusKey }[];
	} = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves `href` -->
<!-- `relative` keeps the icons' hidden words inside, or they make the page wider on phones. -->
<nav
	aria-label={label}
	class="relative flex max-w-full self-start overflow-x-auto rounded-xl bg-muted p-1"
>
	{#each tabs as tab (tab.href)}
		<a
			href={tab.href}
			aria-current={tab.active ? 'page' : undefined}
			class={[
				'inline-flex min-h-11 items-center gap-2 rounded-lg px-5 font-heading font-bold whitespace-nowrap',
				tab.active
					? 'bg-card text-foreground shadow-sm hover:text-foreground'
					: 'text-muted-foreground hover:text-foreground'
			]}
		>
			{#if tab.status}
				<span aria-hidden="true" class="inline-flex">
					<StatusBadge status={tab.status} iconOnly />
				</span>
			{/if}
			{tab.label}
		</a>
	{/each}
</nav>
