<script lang="ts">
	import { statuses, type StatusKey, type StatusTone } from '#lib/status.js';

	/**
	 * `iconOnly` is for dense lists that explain the icons elsewhere (e.g. in their tabs); the word stays as a
	 * tooltip and for screen readers.
	 */
	let { status, iconOnly = false }: { status: StatusKey; iconOnly?: boolean } = $props();

	const tones: Record<StatusTone, string> = {
		open: 'bg-status-open text-status-open-foreground',
		forwarded: 'bg-status-forwarded text-status-forwarded-foreground',
		success: 'bg-status-success text-status-success-foreground',
		rejected: 'bg-status-rejected text-status-rejected-foreground',
		ended: 'bg-status-ended text-status-ended-foreground'
	};

	const current = $derived(statuses[status]);
</script>

<span
	title={iconOnly ? current.label() : undefined}
	class={[
		'inline-flex items-center rounded-full',
		iconOnly
			? 'p-1'
			: 'gap-1.5 py-[5px] pr-3 pl-[9px] text-[15px] leading-tight font-semibold whitespace-nowrap',
		tones[current.tone]
	]}
>
	<current.icon class="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
	<span class={iconOnly ? 'sr-only' : undefined}>{current.label()}</span>
</span>
