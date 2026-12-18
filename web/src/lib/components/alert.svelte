<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import InfoIcon from '@lucide/svelte/icons/info';
	import type { Snippet } from 'svelte';

	/** Notice box. `error` is announced right away by screen readers. */
	let {
		tone = 'info',
		title,
		children
	}: { tone?: 'error' | 'info'; title: string; children?: Snippet } = $props();
</script>

<div
	role={tone === 'error' ? 'alert' : 'status'}
	class={[
		'flex gap-3 rounded-2xl p-4',
		tone === 'error'
			? 'bg-status-rejected text-status-rejected-foreground'
			: 'bg-info-soft text-info-hover'
	]}
>
	{#if tone === 'error'}
		<CircleAlertIcon class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
	{:else}
		<InfoIcon class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
	{/if}
	<div class="text-foreground">
		<p class="font-bold">{title}</p>
		{#if children}<div class="mt-0.5">{@render children()}</div>{/if}
	</div>
</div>
