<script lang="ts">
	import { intProxy, type SuperForm } from 'sveltekit-superforms';
	import Field from '#lib/components/field.svelte';
	import NativeSelect from '#lib/components/native-select.svelte';
	import { Input } from '#lib/components/ui/input/index.js';
	import { GENDERS, YEARS, errorText, genderLabels } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { StudentData } from './schema';

	/** Name, gender, year and email of a student; for the dialogs that add or edit one. */
	let { superform }: { superform: SuperForm<StudentData> } = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors } = superform;
	const year = intProxy(form, 'year', { empty: 'undefined' });
</script>

<Field id="student-name" label={m.field_name()} error={errorText($errors.name)}>
	{#snippet children(props)}
		<Input
			{...props}
			name="name"
			placeholder={m.students_name_placeholder()}
			bind:value={$form.name}
		/>
	{/snippet}
</Field>
<div class="grid gap-5 desktop:grid-cols-2">
	<Field id="student-gender" label={m.field_gender()} error={errorText($errors.gender)}>
		{#snippet children(props)}
			<NativeSelect {...props} name="gender" bind:value={$form.gender}>
				<option value="" disabled>{m.select_placeholder()}</option>
				{#each GENDERS as gender (gender)}
					<option value={gender}>{genderLabels[gender]()}</option>
				{/each}
			</NativeSelect>
		{/snippet}
	</Field>
	<Field id="student-year" label={m.field_year()} error={errorText($errors.year)}>
		{#snippet children(props)}
			<NativeSelect {...props} name="year" bind:value={$year}>
				<option value="" disabled>{m.select_placeholder()}</option>
				{#each YEARS as option (option)}
					<option value={String(option)}>{m.year_option({ year: option })}</option>
				{/each}
			</NativeSelect>
		{/snippet}
	</Field>
</div>
<Field id="student-email" label={m.students_email_label()} error={errorText($errors.email)}>
	{#snippet children(props)}
		<Input {...props} name="email" type="email" autocomplete="off" bind:value={$form.email} />
	{/snippet}
</Field>
