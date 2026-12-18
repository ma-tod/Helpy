<script lang="ts">
	import type { Snippet } from 'svelte';

	/** The page's one H1 (yellow marker), optional intro text and actions on the right. */
	let { title, intro, actions }: { title: string; intro?: string; actions?: Snippet } = $props();
</script>

<div class="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
	<div class="flex min-w-0 flex-[1_1_340px] flex-col gap-2.5">
		<h1
			class="font-heading text-2xl leading-[1.22] font-extrabold tracking-[-0.01em] uppercase desktop:text-[clamp(27px,5vw,40px)]"
		>
			<span class="mark">{title}</span>
		</h1>
		{#if intro}
			<p class="max-w-[640px] text-base text-pretty text-muted-foreground desktop:text-lg">
				{intro}
			</p>
		{/if}
	</div>
	{#if actions}
		<div class="flex flex-wrap gap-3">{@render actions()}</div>
	{/if}
</div>
