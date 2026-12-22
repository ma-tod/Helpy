<script lang="ts">
	import MenuIcon from '@lucide/svelte/icons/menu';
	import XIcon from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import Logo from '#lib/components/logo.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import { navigation, type Role } from '#lib/navigation.js';
	import { m } from '#lib/paraglide/messages.js';
	import LegalLinks from '#lib/legal/legal-links.svelte';
	import AccountFooter from './account-footer.svelte';
	import NavList from './nav-list.svelte';

	/**
	 * Frame of every page after login: sidebar from 861px, below that a top bar with the menu in a sheet.
	 * `counts` puts a number next to a menu item, keyed by its href.
	 */
	let {
		role,
		name,
		counts = {},
		children
	}: { role: Role; name: string; counts?: Record<string, number>; children: Snippet } = $props();

	let menuOpen = $state(false);
	afterNavigate(() => (menuOpen = false));

	const items = $derived(navigation[role]);
</script>

<div class="min-h-dvh desktop:flex">
	<header
		class="flex items-center justify-between border-b bg-card py-2.5 pr-2 pl-5 desktop:hidden"
	>
		<Logo size="sm" />
		<Sheet.Root bind:open={menuOpen}>
			<Sheet.Trigger>
				{#snippet child({ props })}
					<Button {...props} variant="ghost" size="icon" aria-label={m.menu_open()}>
						<MenuIcon class="size-6" />
					</Button>
				{/snippet}
			</Sheet.Trigger>
			<Sheet.Content
				side="left"
				showCloseButton={false}
				class="w-[85%] max-w-[360px] gap-5 border-r-0 px-4 pt-3 pb-6 data-[side=left]:sm:max-w-[360px]"
			>
				<div class="flex items-center justify-between">
					<Logo size="sm" />
					<Sheet.Close>
						{#snippet child({ props })}
							<Button {...props} variant="ghost" size="icon" aria-label={m.menu_close()}>
								<XIcon class="size-6" />
							</Button>
						{/snippet}
					</Sheet.Close>
				</div>
				<Sheet.Title class="sr-only">{m.main_menu()}</Sheet.Title>
				<NavList {items} {counts} />
				<AccountFooter {name} {role} />
			</Sheet.Content>
		</Sheet.Root>
	</header>

	<aside
		class="sticky top-0 hidden h-dvh w-[296px] shrink-0 flex-col gap-8 overflow-y-auto border-r bg-sidebar px-5 pt-7 pb-6 desktop:flex"
	>
		<div class="px-1.5"><Logo /></div>
		<NavList {items} {counts} />
		<AccountFooter {name} {role} />
		<LegalLinks class="px-1.5" />
	</aside>

	<main class="min-w-0 flex-1 px-4 pt-6 pb-12 desktop:px-12 desktop:pt-11 desktop:pb-16">
		<div class="mx-auto flex max-w-[1072px] flex-col gap-7">
			{@render children()}
			<!-- On the phone at the end of the page; from 861px under the sidebar. -->
			<LegalLinks class="mt-6 border-t pt-5 desktop:hidden" />
		</div>
	</main>
</div>
