<script lang="ts">
	import type { SuperForm } from 'sveltekit-superforms';
	import { intProxy } from 'sveltekit-superforms';
	import Field from '#lib/components/field.svelte';
	import SubjectRows from '#lib/components/subject-rows.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import NativeSelect from '#lib/components/native-select.svelte';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { GENDERS, INFO_MAX, YEARS, errorText, genderLabels } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { ReportData } from './schema';

	/** The cards of the report form (student, subjects, free text), shared by reporting and editing. */
	let {
		superform,
		subjects
	}: { superform: SuperForm<ReportData>; subjects: { id: string; label: string }[] } = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors } = superform;
	// svelte-ignore state_referenced_locally
	const year = intProxy(superform.form, 'student_year', { empty: 'undefined' });
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>{m.report_student_title()}</Card.Title>
		<Card.Description>{m.report_student_hint()}</Card.Description>
	</Card.Header>
	<Card.Content class="gap-5">
		<Field id="student-name" label={m.field_name()} error={errorText($errors.student_name)}>
			{#snippet children(props)}
				<Input {...props} name="student_name" bind:value={$form.student_name} />
			{/snippet}
		</Field>
		<div class="grid gap-5 desktop:grid-cols-2">
			<Field id="student-gender" label={m.field_gender()} error={errorText($errors.student_gender)}>
				{#snippet children(props)}
					<NativeSelect {...props} name="student_gender" bind:value={$form.student_gender}>
						<option value="" disabled>{m.select_placeholder()}</option>
						{#each GENDERS as gender (gender)}
							<option value={gender}>{genderLabels[gender]()}</option>
						{/each}
					</NativeSelect>
				{/snippet}
			</Field>
			<Field id="student-year" label={m.field_year()} error={errorText($errors.student_year)}>
				{#snippet children(props)}
					<NativeSelect {...props} name="student_year" bind:value={$year}>
						<option value="" disabled>{m.select_placeholder()}</option>
						{#each YEARS as option (option)}
							<option value={String(option)}>{m.year_option({ year: option })}</option>
						{/each}
					</NativeSelect>
				{/snippet}
			</Field>
		</div>
		<Field
			id="student-email"
			label={m.students_email_label()}
			error={errorText($errors.student_email)}
		>
			{#snippet children(props)}
				<Input
					{...props}
					name="student_email"
					type="email"
					autocomplete="off"
					bind:value={$form.student_email}
				/>
			{/snippet}
		</Field>
	</Card.Content>
</Card.Root>

<SubjectRows {superform} {subjects} />

<Card.Root>
	<Card.Header><Card.Title>{m.report_info_title()}</Card.Title></Card.Header>
	<Card.Content>
		<Field
			id="report-info"
			label={m.report_info()}
			hint={m.report_info_hint({ count: $form.info.length, max: INFO_MAX })}
			error={errorText($errors.info)}
		>
			{#snippet children(props)}
				<Textarea {...props} name="info" maxlength={INFO_MAX} bind:value={$form.info} />
			{/snippet}
		</Field>
	</Card.Content>
</Card.Root>
