<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import HoursBlocks from '#lib/components/hours-blocks.svelte';
	import { formatHours } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.js';

	/**
	 * Subjects with their hours: hour blocks, the subject in bold and a muted detail ("2 h per week" by default).
	 * `ended` greys the blocks out, `done` shows a check instead (everything taken), `large` is for list cards.
	 */
	let {
		subjects,
		detail = (hours) => m.hours_per_week({ hours }),
		ended = false,
		done = false,
		large = false,
		class: className
	}: {
		subjects: { label: string; hours: number }[];
		detail?: (hours: string) => string;
		ended?: boolean;
		done?: boolean;
		large?: boolean;
		class?: string;
	} = $props();
</script>

<ul class={cn('flex flex-col gap-2.5', className)}>
	{#each subjects as subject (subject.label)}
		<li class="flex flex-wrap items-center gap-3">
			{#if done}
				<CheckIcon class="size-5 shrink-0" aria-hidden="true" />
			{:else}
				<HoursBlocks hours={subject.hours} {ended} />
			{/if}
			<span>
				<strong class={['font-heading font-bold', large && 'text-xl']}>{subject.label}</strong>
				<span class="text-muted-foreground">{detail(formatHours(subject.hours))}</span>
			</span>
		</li>
	{/each}
</ul>
