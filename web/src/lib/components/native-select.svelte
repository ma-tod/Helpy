<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import type { HTMLSelectAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/** Native select in the design's look: works without JavaScript and with the phone's own picker. */
	let {
		value = $bindable(),
		class: className,
		children,
		...restProps
	}: Omit<HTMLSelectAttributes, 'value'> & { value?: string } = $props();
</script>

<div class="relative">
	<select
		bind:value
		class={cn(
			'min-h-[50px] w-full cursor-pointer appearance-none rounded-lg border-[1.5px] border-input bg-card py-2.5 pr-10 pl-3.5 text-base text-foreground disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive',
			className
		)}
		{...restProps}
	>
		{@render children?.()}
	</select>
	<ChevronDownIcon
		class="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2"
		aria-hidden="true"
	/>
</div>
