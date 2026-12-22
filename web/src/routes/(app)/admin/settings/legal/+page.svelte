<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { resolve } from '$app/paths';
	import { superForm } from 'sveltekit-superforms';
	import BackLink from '#lib/components/back-link.svelte';
	import Field from '#lib/components/field.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { errorText } from '#lib/forms.js';
	import { LEGAL_TEXT_MAX } from '#lib/legal/schema.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The terms as saved: a change to them makes everyone agree again, so saving asks first.
	// svelte-ignore state_referenced_locally
	let savedTerms = data.form.data.terms_school;
	let asking = $state(false);
	let confirmed = false;
	let formElement: HTMLFormElement;

	// svelte-ignore state_referenced_locally
	const { form, errors, submitting, enhance } = superForm(data.form, {
		resetForm: false,
		taintedMessage: () => confirm(m.settings_unsaved()),
		onSubmit({ cancel }) {
			if ($form.terms_school !== savedTerms && !confirmed) {
				cancel();
				asking = true;
			}
			confirmed = false;
		},
		onUpdated({ form }) {
			if (form.message === 'saved') {
				savedTerms = form.data.terms_school;
				toast.success(m.legal_saved());
			}
		}
	});

	function saveNewTerms() {
		asking = false;
		confirmed = true;
		formElement.requestSubmit();
	}

	const fields = [
		{ name: 'imprint', label: m.legal_imprint, hint: m.legal_imprint_hint },
		{ name: 'privacy_school', label: m.legal_privacy, hint: m.legal_privacy_hint },
		{ name: 'terms_school', label: m.terms_title, hint: m.legal_terms_hint }
	] as const;
</script>

<svelte:head><title>{m.legal_edit_title()} · {m.app_name()}</title></svelte:head>

<BackLink href={resolve('/(app)/admin/settings')} label={m.nav_settings()} />

<form method="POST" novalidate class="flex flex-col gap-7" use:enhance bind:this={formElement}>
	<PageHeader title={m.legal_edit_title()} intro={m.legal_edit_intro()} />

	{#each fields as field (field.name)}
		<Card.Root>
			<Card.Header><Card.Title>{field.label()}</Card.Title></Card.Header>
			<Card.Content>
				<Field
					id={field.name}
					label={m.legal_school_text()}
					hint={`${field.hint()} ${m.legal_characters({ count: $form[field.name].length, max: LEGAL_TEXT_MAX })}`}
					error={errorText($errors[field.name])}
				>
					{#snippet children(props)}
						<Textarea
							{...props}
							name={field.name}
							rows={8}
							maxlength={LEGAL_TEXT_MAX}
							bind:value={$form[field.name]}
						/>
					{/snippet}
				</Field>
				{#if field.name === 'terms_school'}
					<p class="mt-3 text-[15px] text-muted-foreground">
						{m.legal_terms_current({ version: data.version })}
					</p>
				{/if}
			</Card.Content>
		</Card.Root>
	{/each}

	<div class="flex justify-end">
		<Button type="submit" disabled={$submitting}>
			{$submitting ? m.sending() : m.save()}
		</Button>
	</div>
</form>

<AlertDialog.Root bind:open={asking}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.legal_new_version_title()}</AlertDialog.Title>
			<AlertDialog.Description>{m.legal_new_version_text()}</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{m.cancel()}</AlertDialog.Cancel>
			<Button onclick={saveNewTerms}>{m.legal_new_version_submit()}</Button>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
