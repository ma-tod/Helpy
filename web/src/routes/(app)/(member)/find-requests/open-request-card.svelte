<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import { resolve } from '$app/paths';
	import HoursBlocks from '#lib/components/hours-blocks.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatHours } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';

	let {
		request
	}: {
		request: {
			id: string;
			subjects: { id: string; label: string; hours: number }[];
			info: string;
			/** The member's own active offer on it, if any. */
			offerId: string | null;
		};
	} = $props();

	const subjectNames = $derived(request.subjects.map((s) => s.label).join(', '));
</script>

<Card.Root size="sm">
	<Card.Content class="h-full gap-[18px]">
		<ul class="flex flex-col gap-2.5">
			{#each request.subjects as subject (subject.id)}
				<li class="flex flex-wrap items-center gap-3">
					<HoursBlocks hours={subject.hours} />
					<span>
						<strong class="font-heading text-xl font-bold">{subject.label}</strong>
						<span class="text-muted-foreground">
							{m.find_hours_open({ hours: formatHours(subject.hours) })}
						</span>
					</span>
				</li>
			{/each}
		</ul>
		{#if request.info}
			<p class="text-pretty">{request.info}</p>
		{/if}
		<div class="mt-auto flex flex-col items-start gap-3">
			{#if request.offerId}
				<span
					class="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-[15px] font-semibold"
				>
					<CheckIcon class="size-4" aria-hidden="true" />
					{m.find_offered()}
				</span>
			{:else}
				<Button
					href={resolve('/(app)/(member)/find-requests/[id]/offer', { id: request.id })}
					aria-label="{m.find_make_offer()}: {subjectNames}"
				>
					{m.find_make_offer()}
				</Button>
			{/if}
		</div>
	</Card.Content>
</Card.Root>
