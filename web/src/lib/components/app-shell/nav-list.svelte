<script lang="ts">
	import { page } from '$app/state';
	import { isActive, menuHref, type NavItem } from '#lib/navigation.js';
	import { m } from '#lib/paraglide/messages.js';

	let { items, counts = {} }: { items: NavItem[]; counts?: Record<string, number> } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- menuHref() resolves the paths -->
<nav aria-label={m.main_menu()} class="flex flex-col gap-1">
	{#each items as item (item.href)}
		{@const active = isActive(item.href, page.url.pathname)}
		{@const count = counts[item.href] ?? 0}
		<a
			href={menuHref(item.href)}
			aria-current={active ? 'page' : undefined}
			class={[
				'flex min-h-12 items-center gap-3 rounded-lg px-3.5 py-2 font-heading text-[15px] text-foreground no-underline hover:text-foreground',
				active ? 'bg-primary font-bold' : 'font-semibold hover:bg-background'
			]}
		>
			<item.icon class="size-5 shrink-0" aria-hidden="true" />
			<span>{item.label()}</span>
			{#if count > 0}
				<span
					aria-hidden="true"
					class="ml-auto min-w-7 rounded-full bg-primary-soft px-2 py-0.5 text-center text-[15px] font-bold text-primary-text"
				>
					{count}
				</span>
				<span class="sr-only">({m.nav_count({ count })})</span>
			{/if}
		</a>
	{/each}
</nav>
