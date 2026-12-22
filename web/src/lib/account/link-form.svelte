<script lang="ts">
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import Alert from '#lib/components/alert.svelte';
	import Field from '#lib/components/field.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';

	/** Email field that asks for a mailed link; once sent, it says to check the inbox (`sentText`). */
	let {
		data,
		sentText
	}: { data: SuperValidated<{ email: string }>; sentText: (email: string) => string } = $props();

	// svelte-ignore state_referenced_locally
	// Kept after sending: the notice names the address.
	const { form, errors, message, submitting, enhance } = superForm(data, { resetForm: false });
</script>

{#if $message === 'sent'}
	<Alert title={m.inbox_title()}>{sentText($form.email)}</Alert>
{:else}
	{#if $message === 'too_many'}
		<Alert tone="error" title={m.too_many_title()}>{m.too_many_text()}</Alert>
	{/if}
	<form method="POST" novalidate class="flex flex-col gap-5" use:enhance>
		<Field id="email" label={m.field_email()} error={errorText($errors.email)}>
			{#snippet children(props)}
				<Input
					{...props}
					name="email"
					type="email"
					autocomplete="email"
					placeholder="name@example.org"
					bind:value={$form.email}
				/>
			{/snippet}
		</Field>
		<Button type="submit" class="self-start" disabled={$submitting}>
			{$submitting ? m.sending() : m.send_link()}
		</Button>
	</form>
{/if}
