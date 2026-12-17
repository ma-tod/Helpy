<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.js';

	let { size = 'md', class: className }: { size?: 'sm' | 'md' | 'lg'; class?: string } = $props();

	const sizes = {
		sm: 'rounded-lg px-2.5 py-1 text-xl',
		md: 'rounded-[11px] px-[13px] py-[5px] text-[26px]',
		lg: 'rounded-[18px] px-[22px] py-[9px] text-[44px]'
	};
</script>

<span
	class={cn(
		'inline-flex items-center bg-primary font-heading leading-[1.15] font-black tracking-[0.02em] text-primary-foreground uppercase',
		sizes[size],
		className
	)}
>
	{m.app_name()}
</span>
