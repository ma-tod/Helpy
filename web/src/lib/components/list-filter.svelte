<script lang="ts" generics="Tab extends string">
	import SearchIcon from '@lucide/svelte/icons/search';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import TabLinks from '#lib/components/tab-links.svelte';
	import { Input } from '#lib/components/ui/input/index.js';
	import type { StatusKey } from '#lib/status.js';

	/**
	 * Tabs and search above a list that the page filters in the browser. Both are in the address (`?status=&q=`), so
	 * a view can be shared; the first tab is the default and needs no `status`.
	 */
	let {
		base,
		tabs,
		tab,
		search = $bindable(),
		tabsLabel,
		searchLabel
	}: {
		/** The page's own address, resolved. */
		base: string;
		tabs: { key: Tab; label: string; status?: StatusKey }[];
		tab: Tab;
		search: string;
		tabsLabel: string;
		searchLabel: string;
	} = $props();

	const all = $derived(tabs[0].key);
	const current = $derived(tabs.find((t) => t.key === tab)!);

	/** The view's address: tab and search. */
	function viewHref(tab: Tab) {
		const params = [
			['status', tab === all ? '' : tab],
			['q', search.trim()]
		].filter(([, value]) => value);
		return params.length ? `${base}?${new URLSearchParams(params)}` : base;
	}

	// Typing filters right away; the address follows after a short pause, without loading anything.
	let timer: ReturnType<typeof setTimeout> | undefined;
	function typed() {
		clearTimeout(timer);
		timer = setTimeout(updateAddress, 300);
	}
	function updateAddress() {
		clearTimeout(timer);
		timer = undefined;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- `base` is resolved above
		void goto(viewHref(tab), { shallow: true, replace: true });
	}
	// Changing the address while the page reloads after a form action would cancel the reload, so do it before.
	function submitted(event: SubmitEvent) {
		if (timer && event.target !== searchForm) updateAddress();
	}
	let searchForm = $state<HTMLFormElement>();
	// A click right after typing wins over the waiting address.
	beforeNavigate(() => {
		clearTimeout(timer);
		timer = undefined;
	});
	// Links and the back button may lead to another search.
	afterNavigate(({ type }) => {
		if (type !== 'link' && type !== 'popstate') return;
		search = new URLSearchParams(location.search).get('q') ?? '';
	});
	$effect(() => () => clearTimeout(timer));
</script>

<svelte:document onsubmitcapture={submitted} />

<div class="flex flex-wrap items-center justify-between gap-4">
	<TabLinks
		label={tabsLabel}
		tabs={tabs.map((t) => ({
			href: viewHref(t.key),
			label: t.label,
			active: t.key === tab,
			status: t.status
		}))}
	/>
	<!-- A plain GET form, so Enter searches without JavaScript. -->
	<form
		bind:this={searchForm}
		action={base}
		role="search"
		class="relative w-full desktop:w-auto desktop:max-w-[380px] desktop:min-w-[240px] desktop:flex-1"
	>
		{#if tab !== all}<input type="hidden" name="status" value={tab} />{/if}
		<SearchIcon
			class="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2"
			aria-hidden="true"
		/>
		<Input
			type="search"
			name="q"
			bind:value={search}
			oninput={typed}
			aria-label={searchLabel}
			placeholder={searchLabel}
			class="pl-11"
		/>
	</form>
</div>
<p class="sr-only" aria-live="polite">{current.label}</p>
