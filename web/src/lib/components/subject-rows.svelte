<script lang="ts" generics="T extends { subject_ids: string[]; hours: number[] }">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import type { SuperForm } from 'sveltekit-superforms';
	import SubjectHoursRow from '#lib/components/subject-hours-row.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { HOURS_MIN, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';

	/** The "Which subjects?" card: one subject + hours row each, posted as `subject_ids` / `hours`. */
	let {
		superform,
		subjects
	}: { superform: SuperForm<T>; subjects: { id: string; label: string }[] } = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors } = superform;

	function addSubject() {
		$form.subject_ids = [...$form.subject_ids, ''];
		$form.hours = [...$form.hours, HOURS_MIN];
	}

	function removeSubject(index: number) {
		$form.subject_ids = $form.subject_ids.filter((_, i) => i !== index);
		$form.hours = $form.hours.filter((_, i) => i !== index);
	}

	// The errors of a generic form aren't typed by field; this one is always there.
	const subjectErrors = $derived(
		($errors as { subject_ids?: { _errors?: string[]; [i: number]: string[] | undefined } })
			.subject_ids
	);
</script>

<Card.Root>
	<Card.Header><Card.Title>{m.request_subjects()}</Card.Title></Card.Header>
	<Card.Content class="gap-3">
		{#each $form.subject_ids, i (i)}
			<SubjectHoursRow
				id="subject-{i}"
				{subjects}
				bind:subjectId={$form.subject_ids[i]}
				bind:hours={$form.hours[i]}
				error={errorText(subjectErrors?.[i])}
				onremove={$form.subject_ids.length > 1 ? () => removeSubject(i) : undefined}
			/>
		{/each}
		{#if subjectErrors?._errors}
			<p class="font-semibold text-destructive-text">{errorText(subjectErrors._errors)}</p>
		{/if}
		<div>
			<Button variant="outline" size="sm" onclick={addSubject}>
				<PlusIcon />{m.add_subject()}
			</Button>
		</div>
	</Card.Content>
</Card.Root>
