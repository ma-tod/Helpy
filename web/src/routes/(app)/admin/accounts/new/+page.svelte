<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import ProfileFields from '#lib/account/profile-fields.svelte';
	import type { CreateRole } from '#lib/account/schema.js';
	import Alert from '#lib/components/alert.svelte';
	import BackLink from '#lib/components/back-link.svelte';
	import ChoiceCard from '#lib/components/choice-card.svelte';
	import Field from '#lib/components/field.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { PASSWORD_MIN, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const superform = superForm(data.form, {
		dataType: 'form',
		onResult({ result }) {
			if (result.type === 'redirect') toast.success(m.account_created());
		}
	});
	const { form, errors, message, submitting, enhance } = superform;

	const role = $derived($form.privileges);
	const roles = [
		['user', m.account_role_user(), m.role_user()],
		['member', m.account_role_member(), m.account_role_member_text()],
		['teacher', m.role_teacher(), m.account_role_teacher_text()],
		['admin', m.role_admin(), m.account_role_admin_text()]
	] as const;
	const back = $derived(
		role === 'member'
			? { href: resolve('/(app)/admin/tutors'), label: m.nav_tutors() }
			: { href: resolve('/(app)/admin/accounts'), label: m.nav_accounts() }
	);
</script>

<svelte:head><title>{m.account_new()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={back.href} label={back.label} />
		<PageHeader title={m.account_new()} intro={m.account_new_intro()} />
	</div>

	<form method="POST" novalidate class="flex flex-col gap-5" use:enhance>
		{#if $message === 'changed'}
			<Alert tone="error" title={m.form_changed()} />
		{/if}

		<Card.Root>
			<Card.Header><Card.Title>{m.accounts_role()}</Card.Title></Card.Header>
			<Card.Content>
				<fieldset
					class="grid gap-3 desktop:grid-cols-2 xl:grid-cols-4"
					onchange={(e) => ($form.privileges = (e.target as HTMLInputElement).value as CreateRole)}
				>
					<legend class="sr-only">{m.accounts_role()}</legend>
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
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Header><Card.Title>{m.account_details()}</Card.Title></Card.Header>
			<Card.Content class="grid gap-5 desktop:grid-cols-2">
				<ProfileFields
					{superform}
					isTutor={role === 'member'}
					allowPrice={data.allowPrice}
					subjects={role === 'member' || role === 'teacher' ? data.subjects : null}
					subjectsLabel={m.nav_subjects()}
				>
					<Field id="email" label={m.field_email()} error={errorText($errors.email)}>
						{#snippet children(props)}
							<Input
								{...props}
								name="email"
								type="email"
								autocomplete="off"
								bind:value={$form.email}
							/>
						{/snippet}
					</Field>
					<!-- Readable on purpose: the admin passes it on to the person. -->
					<Field
						id="password"
						label={m.field_password()}
						hint={m.account_password_hint({ min: PASSWORD_MIN })}
						error={errorText($errors.password)}
					>
						{#snippet children(props)}
							<Input {...props} name="password" autocomplete="off" spellcheck={false} />
						{/snippet}
					</Field>
				</ProfileFields>
			</Card.Content>
		</Card.Root>

		<div class="flex flex-wrap items-center gap-3 max-desktop:*:w-full">
			<Button type="submit" disabled={$submitting}>
				{$submitting ? m.sending() : m.account_new()}
			</Button>
			<Button variant="ghost" href={back.href}>{m.cancel()}</Button>
		</div>
	</form>
</div>
