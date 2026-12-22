<script lang="ts">
	import { resolve } from '$app/paths';
	import { superForm } from 'sveltekit-superforms';
	import Alert from '#lib/components/alert.svelte';
	import CheckInput from '#lib/components/check-input.svelte';
	import CheckboxChip from '#lib/components/checkbox-chip.svelte';
	import ChoiceCard from '#lib/components/choice-card.svelte';
	import Field from '#lib/components/field.svelte';
	import NativeSelect from '#lib/components/native-select.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import YearSelect from '#lib/components/year-select.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import {
		APPLICATION_MAX,
		BIO_MAX,
		GENDERS,
		PASSWORD_MIN,
		errorText,
		genderLabels,
		type RegisterRole
	} from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import Registered from './registered.svelte';
	import type { PageProps } from './$types';

	let { data, form: result }: PageProps = $props();

	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const { form, errors, message, submitting, enhance } = superForm(data.form);
	const hasErrors = $derived(Object.keys($errors).length > 0);

	// The role decides which fields are shown. Without JavaScript the tutor's fields stay visible
	// and are ignored for other roles.
	const role = $derived($form.privileges);

	const roles = $derived(
		(
			[
				['member', m.register_role_member(), m.register_role_member_text()],
				['user', m.register_role_user(), m.register_role_user_text()],
				['teacher', m.register_role_teacher(), m.register_role_teacher_text()]
			] as const
		).filter(([key]) => key !== 'teacher' || data.settings.allow_teacher_accounts)
	);
</script>

<svelte:head><title>{m.register_title()} · {m.app_name()}</title></svelte:head>

{#if result && 'registered' in result && result.registered}
	<Registered email={result.registered.email} role={result.registered.privileges} />
{:else}
	<SimplePage width="lg">
		<PageHeader title={m.register_title()} intro={m.register_intro()} />

		{#if $message === 'not_allowed'}
			<Alert tone="error" title={m.register_not_allowed_title()}>
				{m.register_not_allowed_text()}
			</Alert>
		{:else if $message === 'too_many'}
			<Alert tone="error" title={m.too_many_title()}>{m.too_many_text()}</Alert>
		{:else if hasErrors}
			<Alert tone="error" title={m.register_errors_title()} />
		{/if}

		<form method="POST" novalidate class="flex flex-col gap-7" use:enhance>
			<Card.Root>
				<Card.Header><Card.Title>{m.register_role_question()}</Card.Title></Card.Header>
				<Card.Content>
					<fieldset
						class="grid gap-3 desktop:grid-cols-3"
						onchange={(e) =>
							($form.privileges = (e.target as HTMLInputElement).value as RegisterRole)}
					>
						<legend class="sr-only">{m.register_role_question()}</legend>
						{#each roles as [key, title, description] (key)}
							<ChoiceCard
								id="role-{key}"
								name="privileges"
								value={key}
								{title}
								{description}
								checked={role === key}
							/>
						{/each}
					</fieldset>
					{#if $errors.privileges}
						<p class="mt-3 font-semibold text-destructive-text">{errorText($errors.privileges)}</p>
					{/if}
				</Card.Content>
			</Card.Root>

			<Card.Root>
				<Card.Header><Card.Title>{m.register_about_you()}</Card.Title></Card.Header>
				<Card.Content class="grid gap-5 desktop:grid-cols-2">
					<Field id="name" label={m.field_name()} error={errorText($errors.name)}>
						{#snippet children(props)}
							<Input {...props} name="name" autocomplete="name" bind:value={$form.name} />
						{/snippet}
					</Field>
					<Field id="gender" label={m.field_gender()} error={errorText($errors.gender)}>
						{#snippet children(props)}
							<NativeSelect {...props} name="gender" bind:value={$form.gender}>
								<option value="" disabled>{m.select_placeholder()}</option>
								{#each GENDERS as gender (gender)}
									<option value={gender}>{genderLabels[gender]()}</option>
								{/each}
							</NativeSelect>
						{/snippet}
					</Field>
					<Field
						id="email"
						label={m.field_email()}
						hint={m.register_email_hint()}
						error={errorText($errors.email)}
					>
						{#snippet children(props)}
							<Input
								{...props}
								name="email"
								type="email"
								autocomplete="email"
								bind:value={$form.email}
							/>
						{/snippet}
					</Field>
					<Field
						id="password"
						label={m.field_password()}
						hint={m.register_password_hint({ min: PASSWORD_MIN })}
						error={errorText($errors.password)}
					>
						{#snippet children(props)}
							<Input {...props} name="password" type="password" autocomplete="new-password" />
						{/snippet}
					</Field>
					<div class="desktop:col-span-2">
						<Field
							id="public_bio"
							label={m.field_bio()}
							hint={m.register_bio_hint({ count: $form.public_bio.length, max: BIO_MAX })}
							error={errorText($errors.public_bio)}
						>
							{#snippet children(props)}
								<Textarea
									{...props}
									name="public_bio"
									maxlength={BIO_MAX}
									bind:value={$form.public_bio}
								/>
							{/snippet}
						</Field>
					</div>
				</Card.Content>
			</Card.Root>

			{#if role === 'member' || role === 'teacher'}
				<Card.Root>
					<Card.Header>
						<Card.Title>
							{role === 'member' ? m.register_tutoring() : m.register_teaching()}
						</Card.Title>
					</Card.Header>
					<Card.Content class="flex flex-col gap-5">
						{#if role === 'member'}
							<div class="grid gap-5 desktop:grid-cols-2">
								<Field id="year" label={m.field_year()} error={errorText($errors.year)}>
									{#snippet children(props)}
										<YearSelect
											{...props}
											name="year"
											value={$form.year?.toString() ?? ''}
											external
										/>
									{/snippet}
								</Field>
								{#if data.settings.allow_member_price}
									<Field
										id="price"
										label={m.field_price()}
										hint={m.register_price_hint()}
										error={errorText($errors.price)}
									>
										{#snippet children(props)}
											<Input {...props} name="price" inputmode="decimal" bind:value={$form.price} />
										{/snippet}
									</Field>
								{/if}
							</div>
						{/if}
						<fieldset class="flex flex-col gap-3">
							<legend class="mb-3 font-semibold">
								{role === 'member' ? m.register_subjects_member() : m.register_subjects_teacher()}
							</legend>
							<div class="flex flex-wrap gap-2.5">
								{#each data.subjects as subject (subject.id)}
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
						{#if role === 'member'}
							<Field
								id="application"
								label={m.field_application()}
								hint={m.register_application_hint({
									count: $form.application.length,
									max: APPLICATION_MAX
								})}
								error={errorText($errors.application)}
							>
								{#snippet children(props)}
									<Textarea
										{...props}
										name="application"
										rows={5}
										maxlength={APPLICATION_MAX}
										bind:value={$form.application}
									/>
								{/snippet}
							</Field>
						{/if}
					</Card.Content>
				</Card.Root>
			{/if}

			<div class="flex flex-col gap-1.5">
				<label class="flex cursor-pointer items-center gap-3">
					<CheckInput
						name="tos"
						checked={$form.tos}
						aria-invalid={$errors.tos ? true : undefined}
						aria-describedby={$errors.tos ? 'tos-error' : undefined}
					/>
					<span>
						{m.register_tos_before()}
						<a href={resolve('/terms')} target="_blank" class="underline underline-offset-2">
							{m.register_tos_link()}
						</a>{m.register_tos_after()}
					</span>
				</label>
				<p class="text-[15px] text-muted-foreground">
					{m.register_privacy_before()}
					<a href={resolve('/privacy')} target="_blank" class="underline underline-offset-2">
						{m.register_privacy_link()}
					</a>{m.register_privacy_after()}
				</p>
				{#if $errors.tos}
					<p id="tos-error" class="font-semibold text-destructive-text">{errorText($errors.tos)}</p>
				{/if}
			</div>

			<div class="flex flex-wrap items-center gap-3">
				<Button type="submit" disabled={$submitting}>
					{$submitting ? m.sending() : m.register_submit()}
				</Button>
				<Button variant="ghost" href={resolve('/(auth)/login')}>{m.register_to_login()}</Button>
			</div>
		</form>
	</SimplePage>
{/if}
