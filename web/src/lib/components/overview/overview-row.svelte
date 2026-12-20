<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import type { Snippet } from 'svelte';

	/** One clickable line in an overview card. Pass `href` resolved. */
	let { href, title, text, aside }: { href: string; title: string; text: string; aside?: Snippet } =
		$props();
</script>

<li>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves `href` -->
	<a
		{href}
		class="-mx-3 flex min-h-16 items-center gap-3 rounded-xl px-3 py-2 text-foreground no-underline hover:bg-muted hover:text-foreground"
	>
		<span class="flex min-w-0 flex-1 flex-col">
			<strong>{title}</strong>
			<span class="text-pretty text-muted-foreground">{text}</span>
		</span>
		{#if aside}{@render aside()}{/if}
		<ChevronRightIcon class="size-5 shrink-0" aria-hidden="true" />
	</a>
</li>
