<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import Avatar from '#lib/components/avatar.svelte';
	import CheckboxChip from '#lib/components/checkbox-chip.svelte';
	import Field from '#lib/components/field.svelte';
	import NativeSelect from '#lib/components/native-select.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { formatDate, formatDateTime } from '#lib/format.js';
	import {
		BIO_MAX,
		GENDERS,
		PASSWORD_MIN,
		SCHOOL_INFO_MAX,
		YEARS,
		errorText,
		genderLabels
	} from '#lib/forms.js';
	import { roleLabel } from '#lib/navigation.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const account = $derived(data.account);
	const options = $derived(data.options);

	// svelte-ignore state_referenced_locally
	const {
		form: profile,
		errors: profileErrors,
		submitting: savingProfile,
		enhance: profileEnhance
	} = superForm(data.profileForm, {
		resetForm: false,
		onUpdated({ form }) {
			if (form.message === 'saved') toast.success(m.request_saved());
		}
	});

	// svelte-ignore state_referenced_locally
	const {
		form: password,
		errors: passwordErrors,
		submitting: savingPassword,
		enhance: passwordEnhance
	} = superForm(data.passwordForm, {
		onUpdated({ form }) {
			if (form.message === 'saved') toast.success(m.password_changed());
		}
	});
</script>

<svelte:head><title>{m.profile_title()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<PageHeader title={m.profile_title()} />

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_300px]">
		<div class="flex min-w-0 flex-col gap-5">
			<Card.Root>
				<Card.Header><Card.Title>{m.profile_details()}</Card.Title></Card.Header>
				<Card.Content>
					<form
						method="POST"
						action="?/profile"
						novalidate
						class="grid gap-5 desktop:grid-cols-2"
						use:profileEnhance
					>
						<Field id="name" label={m.field_name()} error={errorText($profileErrors.name)}>
							{#snippet children(props)}
								<Input {...props} name="name" autocomplete="name" bind:value={$profile.name} />
							{/snippet}
						</Field>
						<Field id="gender" label={m.field_gender()} error={errorText($profileErrors.gender)}>
							{#snippet children(props)}
								<NativeSelect {...props} name="gender" bind:value={$profile.gender}>
									{#each GENDERS as gender (gender)}
										<option value={gender}>{genderLabels[gender]()}</option>
									{/each}
								</NativeSelect>
							{/snippet}
						</Field>
						<div class="desktop:col-span-2">
							<Field
								id="public_bio"
								label={m.field_bio()}
								hint={m.register_bio_hint({ count: $profile.public_bio.length, max: BIO_MAX })}
								error={errorText($profileErrors.public_bio)}
							>
								{#snippet children(props)}
									<Textarea
										{...props}
										name="public_bio"
										maxlength={BIO_MAX}
										bind:value={$profile.public_bio}
									/>
								{/snippet}
							</Field>
						</div>
						{#if options.isTutor}
							<Field id="year" label={m.field_year()} error={errorText($profileErrors.year)}>
								{#snippet children(props)}
									<NativeSelect {...props} name="year" value={$profile.year?.toString() ?? ''}>
										<option value="" disabled>{m.select_placeholder()}</option>
										{#each YEARS as year (year)}
											<option value={String(year)}>{m.year_option({ year })}</option>
										{/each}
									</NativeSelect>
								{/snippet}
							</Field>
							{#if options.allowPrice}
								<Field
									id="price"
									label={m.field_price()}
									hint={m.register_price_hint()}
									error={errorText($profileErrors.price)}
								>
									{#snippet children(props)}
										<Input
											{...props}
											name="price"
											inputmode="decimal"
											bind:value={$profile.price}
										/>
									{/snippet}
								</Field>
							{/if}
						{/if}
						{#if options.subjects}
							<fieldset class="desktop:col-span-2">
								<legend class="mb-3 font-semibold">{m.profile_subjects()}</legend>
								<div class="flex flex-wrap gap-2.5">
									{#each options.subjects as subject (subject.id)}
										<CheckboxChip
											id="subject-{subject.id}"
											name="subjects"
											value={subject.id}
											label={subject.label}
											checked={$profile.subjects.includes(subject.id)}
										/>
									{/each}
								</div>
							</fieldset>
						{/if}
						{#if account.privileges !== 'admin'}
							<div class="desktop:col-span-2">
								<Field
									id="admin_info"
									label={m.profile_school_info()}
									hint={m.profile_school_info_hint({
										count: $profile.admin_info.length,
										max: SCHOOL_INFO_MAX
									})}
									error={errorText($profileErrors.admin_info)}
								>
									{#snippet children(props)}
										<Textarea
											{...props}
											name="admin_info"
											maxlength={SCHOOL_INFO_MAX}
											bind:value={$profile.admin_info}
										/>
									{/snippet}
								</Field>
							</div>
						{/if}
						<div class="desktop:col-span-2">
							<Button type="submit" disabled={$savingProfile} class="max-desktop:w-full">
								{$savingProfile ? m.sending() : m.save_changes()}
							</Button>
						</div>
					</form>
				</Card.Content>
			</Card.Root>

			<Card.Root>
				<Card.Header><Card.Title>{m.password_title()}</Card.Title></Card.Header>
				<Card.Content>
					<form
						method="POST"
						action="?/password"
						novalidate
						class="grid gap-5 desktop:grid-cols-2"
						use:passwordEnhance
					>
						<!-- Lets password managers tell whose password changes. -->
						<input
							type="text"
							name="username"
							value={account.email}
							autocomplete="username"
							hidden
							readonly
						/>
						<Field
							id="old_password"
							label={m.field_old_password()}
							error={errorText($passwordErrors.old_password)}
						>
							{#snippet children(props)}
								<Input
									{...props}
									name="old_password"
									type="password"
									autocomplete="current-password"
									bind:value={$password.old_password}
								/>
							{/snippet}
						</Field>
						<Field
							id="new_password"
							label={m.field_new_password()}
							hint={m.register_password_hint({ min: PASSWORD_MIN })}
							error={errorText($passwordErrors.new_password)}
						>
							{#snippet children(props)}
								<Input
									{...props}
									name="new_password"
									type="password"
									autocomplete="new-password"
									bind:value={$password.new_password}
								/>
							{/snippet}
						</Field>
						<div class="desktop:col-span-2">
							<Button
								type="submit"
								variant="outline"
								disabled={$savingPassword}
								class="max-desktop:w-full"
							>
								{$savingPassword ? m.sending() : m.password_title()}
							</Button>
						</div>
					</form>
				</Card.Content>
			</Card.Root>
		</div>

		<div class="flex flex-col gap-5">
			<Card.Root size="sm">
				<Card.Content class="gap-5">
					<div class="flex items-center gap-3.5">
						<Avatar name={account.name} size="lg" />
						<div class="min-w-0">
							<strong class="block font-heading text-lg leading-snug font-bold">
								{account.name}
							</strong>
							<span class="text-muted-foreground">{roleLabel[account.privileges]()}</span>
						</div>
					</div>
					<div>
						<StatusBadge status={account.approved ? 'approved' : 'awaiting_approval'} />
					</div>
					<dl class="flex flex-col gap-4 border-t pt-5">
						<div class="flex min-w-0 flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.profile_email()}</dt>
							<dd class="font-bold break-all">{account.email}</dd>
						</div>
						<div class="flex flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.profile_since()}</dt>
							<dd class="font-bold">{formatDate(account.createdAt)}</dd>
						</div>
						{#if account.lastOnline}
							<div class="flex flex-col gap-0.5">
								<dt class="text-[15px] text-muted-foreground">{m.profile_last_online()}</dt>
								<dd class="font-bold">{formatDateTime(account.lastOnline)}</dd>
							</div>
						{/if}
					</dl>
				</Card.Content>
			</Card.Root>
		</div>
	</div>
</div>
