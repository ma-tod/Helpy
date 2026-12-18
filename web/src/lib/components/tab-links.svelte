<script lang="ts">
	/**
	 * Tabs as links (e.g. `?ended`), so they work without JS and the view can be shared.
	 * Pass `href` already resolved.
	 */
	let { label, tabs }: { label: string; tabs: { href: string; label: string; active: boolean }[] } =
		$props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves `href` -->
<nav aria-label={label} class="flex self-start rounded-xl bg-muted p-1">
	{#each tabs as tab (tab.href)}
		<a
			href={tab.href}
			aria-current={tab.active ? 'page' : undefined}
			class={[
				'inline-flex min-h-11 items-center rounded-lg px-5 font-heading font-bold',
				tab.active
					? 'bg-card text-foreground shadow-sm hover:text-foreground'
					: 'text-muted-foreground hover:text-foreground'
			]}
		>
			{tab.label}
		</a>
	{/each}
</nav>
