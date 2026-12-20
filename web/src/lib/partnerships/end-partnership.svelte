<script lang="ts">
	import CircleStopIcon from '@lucide/svelte/icons/circle-stop';
	import type { Snippet } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import Alert from '#lib/components/alert.svelte';
	import Field from '#lib/components/field.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { INFO_MAX, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';

	/** The button that ends a partnership, with its dialog; posts the reason to the page's `end` action. */
	let { data, text }: { data: SuperValidated<{ end_reason: string }>; text: Snippet } = $props();

	let open = $state(false);
	// svelte-ignore state_referenced_locally
	const { form, errors, message, submitting, enhance } = superForm(data, {
		onResult({ result }) {
			if (result.type === 'redirect') {
				open = false;
				toast.success(m.partnership_ended());
			}
		}
	});
</script>

<AlertDialog.Root bind:open>
	<AlertDialog.Trigger class={buttonVariants({ variant: 'destructive-outline' })}>
		<CircleStopIcon />{m.partnership_end()}
	</AlertDialog.Trigger>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.partnership_end_title()}</AlertDialog.Title>
			<AlertDialog.Description>{@render text()}</AlertDialog.Description>
		</AlertDialog.Header>
		<form method="POST" action="?/end" novalidate class="flex flex-col gap-5" use:enhance>
			{#if $message === 'changed'}
				<Alert tone="error" title={m.form_changed()} />
			{/if}
			<Field
				id="end-reason"
				label={m.partnership_end_reason()}
				hint={m.partnership_end_reason_hint({ count: $form.end_reason.length, max: INFO_MAX })}
				error={errorText($errors.end_reason)}
			>
				{#snippet children(props)}
					<Textarea
						{...props}
						name="end_reason"
						maxlength={INFO_MAX}
						bind:value={$form.end_reason}
					/>
				{/snippet}
			</Field>
			<AlertDialog.Footer>
				<AlertDialog.Cancel>{m.back()}</AlertDialog.Cancel>
				<Button type="submit" variant="destructive" disabled={$submitting}>
					<CircleStopIcon />{m.partnership_end()}
				</Button>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
