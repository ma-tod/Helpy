<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import { resolve } from '$app/paths';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import { studentLine, type RequestStudent } from '#lib/requests/request-student.js';

	let {
		request
	}: {
		request: {
			id: string;
			subjects: { id: string; label: string; hours: number }[];
			info: string;
			student: RequestStudent | null;
			/** The member's own active offer on it, if any. */
			offerId: string | null;
		};
	} = $props();

	const subjectNames = $derived(request.subjects.map((s) => s.label).join(', '));
</script>

<Card.Root size="sm">
	<Card.Content class="h-full gap-[18px]">
		{#if request.student}
			<p class="font-semibold">{studentLine(request.student)}</p>
		{/if}
		<SubjectHoursList
			subjects={request.subjects}
			detail={(hours: string) => m.find_hours_open({ hours })}
			large
		/>
		{#if request.info}
			<p class="text-pretty">{request.info}</p>
		{/if}
		<div class="mt-auto flex flex-wrap items-center gap-3">
			{#if request.offerId}
				<span
					class="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-[15px] font-semibold"
				>
					<CheckIcon class="size-4" aria-hidden="true" />
					{m.find_offered()}
				</span>
				<Button
					variant="outline"
					href={resolve('/(app)/(member)/my-offers/[id]', { id: request.offerId })}
					aria-label="{m.find_view_offer()}: {subjectNames}"
				>
					{m.find_view_offer()}
				</Button>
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
