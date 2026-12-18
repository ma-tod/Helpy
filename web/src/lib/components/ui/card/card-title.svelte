<script lang="ts">
	import { cn, type WithElementRef } from '#lib/utils.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLHeadingElement>> = $props();
</script>

<h2
	bind:this={ref}
	data-slot="card-title"
	class={cn(
		'font-heading text-[19px] leading-snug font-bold desktop:text-[22px] desktop:group-data-[size=sm]/card:text-xl',
		className
	)}
	{...restProps}
>
	{@render children?.()}
</h2>
