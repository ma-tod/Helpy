<script lang="ts">
	import { cn, type WithElementRef } from '#lib/utils.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		children,
		size = 'default',
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLElement>> & {
		/** `sm` for the cards on overview pages (24px instead of 32px padding). */
		size?: 'default' | 'sm';
	} = $props();
</script>

<section
	bind:this={ref}
	data-slot="card"
	data-size={size}
	class={cn(
		'group/card flex min-w-0 flex-col gap-4 rounded-2xl border bg-card py-(--card-spacing) text-card-foreground [--card-spacing:18px] desktop:gap-5 desktop:rounded-xl desktop:[--card-spacing:--spacing(8)] desktop:data-[size=sm]:[--card-spacing:--spacing(6)]',
		className
	)}
	{...restProps}
>
	{@render children?.()}
</section>
