<script lang="ts">
	import { initials } from '#lib/format.js';
	import { cn } from '#lib/utils.js';

	/** Initials in a yellow circle; decoration, the name always stands next to it. */
	let { name, size = 'default' }: { name: string; size?: 'default' | 'lg' } = $props();
</script>

<span
	aria-hidden="true"
	class={cn(
		'inline-flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-heading font-bold text-primary-text',
		size === 'lg' ? 'size-14 text-[19px]' : 'size-11 text-[15px]'
	)}
>
	{initials(name)}
</span>
