<script lang="ts">
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EyeOffIcon from '@lucide/svelte/icons/eye-off';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import Alert from '#lib/components/alert.svelte';
	import Field from '#lib/components/field.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { PASSWORD_MIN, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors, message, submitting, enhance } = superForm(data.form);
	let visible = $state(false);
</script>

<svelte:head><title>{m.reset_title()} · {m.app_name()}</title></svelte:head>

<SimplePage>
	<PageHeader title={m.reset_title()} />
	{#if $message === 'invalid_link'}
		<Alert tone="error" title={m.reset_invalid_title()}>{m.reset_invalid_text()}</Alert>
		<Button href={resolve('/(auth)/forgot-password')} class="self-start">
			{m.reset_new_link()}
		</Button>
	{:else}
		{#if $message === 'too_many'}
			<Alert tone="error" title={m.too_many_title()}>{m.too_many_text()}</Alert>
		{/if}
		<form method="POST" novalidate class="flex flex-col gap-5" use:enhance>
			<input type="hidden" name="token" value={$form.token} />
			<Field
				id="password"
				label={m.field_new_password()}
				hint={m.register_password_hint({ min: PASSWORD_MIN })}
				error={errorText($errors.password)}
			>
				{#snippet children(props)}
					<div class="relative">
						<Input
							{...props}
							name="password"
							type={visible ? 'text' : 'password'}
							autocomplete="new-password"
							class="pr-14"
							bind:value={$form.password}
						/>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							class="absolute top-1/2 right-[3px] -translate-y-1/2"
							aria-label={visible ? m.password_hide() : m.password_show()}
							aria-pressed={visible}
							onclick={() => (visible = !visible)}
						>
							{#if visible}<EyeOffIcon />{:else}<EyeIcon />{/if}
						</Button>
					</div>
				{/snippet}
			</Field>
			<!-- Shown or hidden together with the field above. -->
			<Field
				id="password_repeat"
				label={m.field_password_repeat()}
				error={errorText($errors.password_repeat)}
			>
				{#snippet children(props)}
					<Input
						{...props}
						name="password_repeat"
						type={visible ? 'text' : 'password'}
						autocomplete="new-password"
						bind:value={$form.password_repeat}
					/>
				{/snippet}
			</Field>
			<Button type="submit" class="self-start" disabled={$submitting}>
				{$submitting ? m.sending() : m.reset_submit()}
			</Button>
		</form>
	{/if}
</SimplePage>
