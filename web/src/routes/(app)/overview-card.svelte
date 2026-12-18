<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { m } from '#lib/paraglide/messages.js';

	/** A section of the overview: title, "All" link to the full page, short list. Pass `href` resolved. */
	let { title, href, children }: { title: string; href: string; children: Snippet } = $props();
</script>

<Card.Root size="sm" class="h-full">
	<Card.Header class="flex flex-row items-center justify-between gap-3">
		<Card.Title>{title}</Card.Title>
		<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves `href` -->
		<a {href} class="underline underline-offset-4">
			{m.overview_all()}<span class="sr-only">: {title}</span>
		</a>
	</Card.Header>
	<Card.Content>{@render children()}</Card.Content>
</Card.Root>
