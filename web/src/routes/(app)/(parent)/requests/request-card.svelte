<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import { resolve } from '$app/paths';
	import HoursBlocks from '#lib/components/hours-blocks.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatHours } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';

	let {
		request
	}: {
		request: {
			id: string;
			student: { name: string; year?: number };
			subjects: { label: string; hours: number }[];
			public_info: string;
			closed: boolean;
			successful: boolean;
			/** Offers waiting for the parent's decision. */
			offers: number;
			partnershipId: string | null;
		};
	} = $props();
</script>

<Card.Root size="sm">
	<Card.Content class="h-full gap-[18px]">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="min-w-0">
				<h2 class="font-heading text-xl leading-snug font-bold">{request.student.name}</h2>
				{#if request.student.year}
					<span class="text-muted-foreground">{m.year_option({ year: request.student.year })}</span>
				{/if}
			</div>
			<div class="flex flex-wrap gap-2">
				{#if request.closed}
					<StatusBadge status="closed" />
					{#if request.successful}<StatusBadge status="placed" />{/if}
				{:else}
					<StatusBadge status="open" />
				{/if}
			</div>
		</div>
		<ul class="flex flex-col gap-2.5">
			{#each request.subjects as subject (subject.label)}
				<li class="flex flex-wrap items-center gap-3">
					{#if request.successful}
						<CheckIcon class="size-5 shrink-0" aria-hidden="true" />
					{:else}
						<HoursBlocks hours={subject.hours} ended={request.closed} />
					{/if}
					<span>
						<strong class="font-heading font-bold">{subject.label}</strong>
						<span class="text-muted-foreground">
							{#if request.successful}
								{m.request_all_taken()}
							{:else if request.closed}
								{m.hours_per_week({ hours: formatHours(subject.hours) })}
							{:else}
								{m.request_hours_open({ hours: formatHours(subject.hours) })}
							{/if}
						</span>
					</span>
				</li>
			{/each}
		</ul>
		{#if request.public_info}
			<p class="text-pretty">{request.public_info}</p>
		{/if}
		<div class="mt-auto flex flex-wrap items-center gap-2">
			<Button
				variant="outline"
				size="sm"
				href={resolve('/(app)/(parent)/requests/[id]', { id: request.id })}
				aria-label="{m.view()}: {request.student.name}"
			>
				{m.view()}
			</Button>
			{#if request.partnershipId}
				<Button
					variant="ghost"
					size="sm"
					href={resolve('/(app)/(parent)/partnerships/[id]', { id: request.partnershipId })}
				>
					{m.request_to_partnership()}
				</Button>
			{/if}
			{#if request.offers}
				<Button size="sm" href={resolve('/(app)/(parent)/offers')}>
					{m.request_offers_count({ count: request.offers })}
				</Button>
			{/if}
		</div>
	</Card.Content>
</Card.Root>
