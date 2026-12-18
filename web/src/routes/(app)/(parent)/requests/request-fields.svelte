<script lang="ts" generics="T extends RequestEditData">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import type { SuperForm } from 'sveltekit-superforms';
	import Field from '#lib/components/field.svelte';
	import SubjectHoursRow from '#lib/components/subject-hours-row.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { HOURS_MIN, INFO_MAX, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { RequestEditData } from '#lib/requests/schema.js';

	/** The "Which subjects?" and info text cards, shared by asking for tutoring and editing a request. */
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

	// The errors of a generic form aren't typed by field; these two are always there.
	const fieldErrors = $derived(
		$errors as {
			subject_ids?: { _errors?: string[]; [i: number]: string[] | undefined };
			public_info?: string[];
		}
	);
	const subjectErrors = $derived(fieldErrors.subject_ids);
	const infoErrors = $derived(fieldErrors.public_info);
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

<Card.Root>
	<Card.Header><Card.Title>{m.request_info_title()}</Card.Title></Card.Header>
	<Card.Content>
		<Field
			id="public-info"
			label={m.request_info()}
			hint={m.request_info_hint({ count: $form.public_info.length, max: INFO_MAX })}
			error={errorText(infoErrors)}
		>
			{#snippet children(props)}
				<Textarea
					{...props}
					name="public_info"
					maxlength={INFO_MAX}
					bind:value={$form.public_info}
				/>
			{/snippet}
		</Field>
	</Card.Content>
</Card.Root>
