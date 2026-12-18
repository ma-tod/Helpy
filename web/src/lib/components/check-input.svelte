<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	/**
	 * Native checkbox in the design's look (black with a yellow check). Native, so it is sent with
	 * the form and works without JavaScript.
	 */
	let {
		checked = $bindable(false),
		size = 'default',
		class: className,
		...restProps
	}: Omit<HTMLInputAttributes, 'type' | 'size'> & { size?: 'default' | 'sm' } = $props();
</script>

<input
	type="checkbox"
	bind:checked
	class={cn(
		"grid shrink-0 cursor-pointer appearance-none place-content-center border-2 border-checkbox-border bg-card before:bg-primary before:opacity-0 before:content-[''] before:[clip-path:polygon(14%_44%,0_65%,50%_100%,100%_16%,80%_0,43%_62%)] checked:border-foreground checked:bg-foreground checked:before:opacity-100 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive",
		// Fixed check size as in the design: a percentage of the auto-sized grid track is 0.
		size === 'sm'
			? 'size-[22px] rounded-[7px] before:size-3'
			: 'size-[26px] rounded-[8px] before:size-3.5',
		className
	)}
	{...restProps}
/>
