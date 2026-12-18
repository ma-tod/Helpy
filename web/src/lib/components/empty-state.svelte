<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Card from '#lib/components/ui/card/index.js';

	/** Friendly empty list: a grid of free hour blocks with one taken, a title, a short text and an action. */
	let { title, text, action }: { title: string; text: string; action?: Snippet } = $props();
</script>

<Card.Root>
	<Card.Content class="items-center gap-5 py-6 text-center desktop:py-8">
		<span aria-hidden="true" class="grid grid-cols-[repeat(4,34px)] gap-2">
			{#each { length: 8 }, i (i)}
				<span
					class={[
						'h-[46px] rounded-[11px]',
						i === 5 ? 'bg-primary' : 'border-2 border-dashed border-control-border'
					]}
				></span>
			{/each}
		</span>
		<h2 class="font-heading text-xl leading-snug font-bold desktop:text-2xl">{title}</h2>
		<p class="max-w-[460px] text-pretty text-muted-foreground desktop:text-[17px]">{text}</p>
		{#if action}{@render action()}{/if}
	</Card.Content>
</Card.Root>
