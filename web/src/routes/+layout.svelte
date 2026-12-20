<script lang="ts">
	import { onMount } from 'svelte';
	import favicon from '#lib/assets/favicon.svg';
	import { Toaster } from '#lib/components/ui/sonner/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import './layout.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// The browser tests wait for this before they click or type (e2e/test.ts).
	onMount(() => document.documentElement.setAttribute('data-hydrated', ''));
</script>

<svelte:head>
	<title>{m.app_name()}</title>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
<Toaster />
