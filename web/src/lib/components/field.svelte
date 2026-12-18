<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import type { Snippet } from 'svelte';
	import { Label } from '#lib/components/ui/label/index.js';

	interface ControlProps {
		id: string;
		'aria-invalid': true | undefined;
		'aria-describedby': string | undefined;
	}

	/**
	 * Label, control and error message below it. Spread the given props onto the control:
	 * `{#snippet children(props)}<Input {...props} />{/snippet}`
	 */
	let {
		id,
		label,
		hint,
		error,
		children
	}: {
		id: string;
		label: string;
		hint?: string;
		error?: string | null;
		children: Snippet<[ControlProps]>;
	} = $props();

	const describedBy = $derived(
		[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
	);
</script>

<div class="flex min-w-0 flex-col gap-1.5">
	<Label for={id}>{label}</Label>
	{@render children({
		id,
		'aria-invalid': error ? true : undefined,
		'aria-describedby': describedBy
	})}
	<!-- Below the control as in the design, so controls side by side stay level. -->
	{#if hint}
		<p id="{id}-hint" class="text-[15px] text-pretty text-muted-foreground">{hint}</p>
	{/if}
	{#if error}
		<p
			id="{id}-error"
			class="flex items-start gap-1.5 text-[15px] font-semibold text-destructive-text"
		>
			<CircleAlertIcon class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span>{error}</span>
		</p>
	{/if}
</div>
