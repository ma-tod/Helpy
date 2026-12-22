<script lang="ts">
	import type { Snippet } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * A legal page's text: our fixed part (`children`), then what the school wrote. The school's text is plain
	 * text - its line breaks are kept, nothing in it is read as HTML.
	 */
	let { school, children }: { school: string; children?: Snippet } = $props();
</script>

<div
	class="flex flex-col gap-3 [&_code]:rounded [&_code]:bg-secondary [&_code]:px-1 [&_code]:text-[15px] [&_h2]:mt-3 [&_h2]:font-heading [&_h2]:text-lg [&_h2]:font-bold [&_h2]:first:mt-0 [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5"
>
	{@render children?.()}
	{#if school.trim()}
		{#if children}<h2>{m.legal_school_part()}</h2>{/if}
		<p class="whitespace-pre-line">{school}</p>
	{/if}
</div>
