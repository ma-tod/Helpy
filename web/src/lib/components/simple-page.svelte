<script lang="ts">
	import type { Snippet } from 'svelte';
	import LanguageSwitch from '#lib/components/language-switch.svelte';
	import LegalLinks from '#lib/legal/legal-links.svelte';
	import Logo from '#lib/components/logo.svelte';
	import { cn } from '#lib/utils.js';

	/** Narrow page without the app frame: registration, terms, errors. */
	let { width = 'md', children }: { width?: 'md' | 'lg'; children: Snippet } = $props();
</script>

<main
	class={cn(
		'mx-auto flex flex-col gap-7 px-4 pt-8 pb-16',
		width === 'lg' ? 'max-w-[820px]' : 'max-w-[620px]'
	)}
>
	<div class="flex items-center justify-between gap-4">
		<Logo />
		<LanguageSwitch />
	</div>
	{@render children()}
	<LegalLinks class="mt-6 border-t pt-5" />
</main>
