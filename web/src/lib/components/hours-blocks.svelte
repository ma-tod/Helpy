<script lang="ts">
	import { hourBlocks } from '#lib/format.js';

	/** Decoration only: the number of hours has to be written next to it. */
	let { hours, ended = false }: { hours: number; ended?: boolean } = $props();
</script>

<span aria-hidden="true" class="inline-flex shrink-0 gap-1">
	{#each hourBlocks(hours) as block, i (i)}
		<span
			class={[
				'h-6 rounded-[5px]',
				block === 'full' ? 'w-4' : 'w-2',
				ended ? 'bg-block-ended' : 'bg-primary'
			]}
		></span>
	{/each}
</span>
