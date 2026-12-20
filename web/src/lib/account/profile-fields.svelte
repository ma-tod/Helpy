<script
	lang="ts"
	generics="T extends { name: string; gender: string; public_bio: string; year?: number; price: string; subjects: string[] }"
>
	import type { Snippet } from 'svelte';
	import type { SuperForm } from 'sveltekit-superforms';
	import CheckboxChip from '#lib/components/checkbox-chip.svelte';
	import Field from '#lib/components/field.svelte';
	import NativeSelect from '#lib/components/native-select.svelte';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { BIO_MAX, GENDERS, YEARS, errorText, genderLabels } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * An account's details, for a two-column grid: the own profile and the admin's forms to create and edit.
	 * `children` go after name and gender.
	 */
	let {
		superform,
		isTutor,
		allowPrice,
		subjects,
		subjectsLabel,
		autocomplete = 'off',
		children: extraFields
	}: {
		superform: SuperForm<T>;
		isTutor: boolean;
		allowPrice: boolean;
		/** The subjects to pick from; null if the account type has none. */
		subjects: { id: string; label: string }[] | null;
		subjectsLabel: string;
		autocomplete?: 'name' | 'off';
		children?: Snippet;
	} = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors } = superform;

	// The errors of a generic form aren't typed by field; these are always there.
	const problems = $derived($errors as Partial<Record<string, string[]>>);
</script>

<Field id="name" label={m.field_name()} error={errorText(problems.name)}>
	{#snippet children(props)}
		<Input {...props} name="name" {autocomplete} bind:value={$form.name} />
	{/snippet}
</Field>
<Field id="gender" label={m.field_gender()} error={errorText(problems.gender)}>
	{#snippet children(props)}
		<NativeSelect {...props} name="gender" bind:value={$form.gender}>
			<option value="" disabled>{m.select_placeholder()}</option>
			{#each GENDERS as gender (gender)}
				<option value={gender}>{genderLabels[gender]()}</option>
			{/each}
		</NativeSelect>
	{/snippet}
</Field>
{@render extraFields?.()}
<div class="desktop:col-span-2">
	<Field
		id="public_bio"
		label={m.field_bio()}
		hint={m.register_bio_hint({ count: $form.public_bio.length, max: BIO_MAX })}
		error={errorText(problems.public_bio)}
	>
		{#snippet children(props)}
			<Textarea {...props} name="public_bio" maxlength={BIO_MAX} bind:value={$form.public_bio} />
		{/snippet}
	</Field>
</div>
{#if isTutor}
	<Field id="year" label={m.field_year()} error={errorText(problems.year)}>
		{#snippet children(props)}
			<NativeSelect {...props} name="year" value={$form.year?.toString() ?? ''}>
				<option value="" disabled>{m.select_placeholder()}</option>
				{#each YEARS as year (year)}
					<option value={String(year)}>{m.year_option({ year })}</option>
				{/each}
			</NativeSelect>
		{/snippet}
	</Field>
	{#if allowPrice}
		<Field
			id="price"
			label={m.field_price()}
			hint={m.register_price_hint()}
			error={errorText(problems.price)}
		>
			{#snippet children(props)}
				<Input {...props} name="price" inputmode="decimal" bind:value={$form.price} />
			{/snippet}
		</Field>
	{/if}
{/if}
{#if subjects}
	<fieldset class="desktop:col-span-2">
		<legend class="mb-3 font-semibold">{subjectsLabel}</legend>
		<div class="flex flex-wrap gap-2.5">
			{#each subjects as subject (subject.id)}
				<CheckboxChip
					id="subject-{subject.id}"
					name="subjects"
					value={subject.id}
					label={subject.label}
					checked={$form.subjects.includes(subject.id)}
				/>
			{/each}
		</div>
	</fieldset>
{/if}
