<script lang="ts">
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { enhance as kitEnhance } from '$app/forms';
	import Field from '#lib/components/field.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import { SUBJECT_LABEL_MAX } from '#lib/subjects/schema.js';
	import type { SubjectRow } from '#lib/subjects/subject-list.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Both read once on purpose; Superforms keeps them up to date after a submit.
	// svelte-ignore state_referenced_locally
	const adding = superForm(data.newForm, {
		// Switching or renaming a subject reloads the page's data; that mustn't empty what is typed here.
		applyAction: 'never',
		onUpdated({ form }) {
			if (form.valid) toast.success(m.subject_added());
		}
	});
	const { form: newForm, errors: newErrors, submitting: newSending, enhance: newEnhance } = adding;

	let renaming = $state(false);
	// svelte-ignore state_referenced_locally
	const rename = superForm(data.renameForm, {
		onUpdated({ form }) {
			if (!form.valid) return;
			renaming = false;
			toast.success(m.subject_renamed());
		}
	});
	const {
		form: renameForm,
		errors: renameErrors,
		submitting: renameSending,
		enhance: renameEnhance
	} = rename;

	/** The subject whose switch is being saved. */
	let switching = $state('');

	const about = (s: SubjectRow) =>
		`${m.students_open_requests({ count: s.openRequests })}, ${m.subject_tutors({ count: s.tutors })}`;
</script>

<svelte:head><title>{m.nav_subjects()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<PageHeader title={m.nav_subjects()} intro={m.admin_subjects_intro()} />

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_300px]">
		<Card.Root size="sm" class="desktop:order-last">
			<Card.Header><Card.Title>{m.subject_new()}</Card.Title></Card.Header>
			<Card.Content>
				<form method="POST" action="?/save" novalidate class="flex flex-col gap-4" use:newEnhance>
					<input type="hidden" name="__superform_id" value="new-subject" />
					<Field id="subject-new" label={m.field_name()} error={errorText($newErrors.label)}>
						{#snippet children(props)}
							<Input
								{...props}
								name="label"
								maxlength={SUBJECT_LABEL_MAX}
								autocomplete="off"
								placeholder={m.subject_placeholder()}
								bind:value={$newForm.label}
							/>
						{/snippet}
					</Field>
					<Button type="submit" disabled={$newSending}><PlusIcon />{m.subject_add()}</Button>
				</form>
			</Card.Content>
		</Card.Root>

		<Card.Root>
			<Card.Content>
				{#if data.subjects.length === 0}
					<p class="text-muted-foreground">{m.admin_subjects_none()}</p>
				{/if}
				<ul class="flex flex-col">
					{#each data.subjects as subject (subject.id)}
						<li
							class="flex flex-col gap-x-4 gap-y-2 py-4 not-first:border-t first:pt-0 last:pb-0 xl:flex-row xl:items-center"
						>
							<div class="min-w-0 flex-1">
								<strong
									class={[
										'block font-heading text-lg break-words',
										!subject.active && 'text-muted-foreground'
									]}
								>
									{subject.label}
								</strong>
								<span class="text-muted-foreground">{about(subject)}</span>
							</div>
							<div class="flex items-center justify-between gap-2 max-xl:-ml-4">
								<Button
									variant="ghost"
									size="sm"
									aria-label={m.subject_rename_label({ subject: subject.label })}
									onclick={() => {
										rename.reset({ data: { id: subject.id, label: subject.label } });
										renaming = true;
									}}
								>
									<PencilIcon />{m.subject_rename()}
								</Button>
								<form
									method="POST"
									action="?/toggle"
									class="flex items-center gap-3"
									use:kitEnhance={() => {
										switching = subject.id;
										return async ({ update }) => {
											await update({ reset: false });
											switching = '';
										};
									}}
								>
									<input type="hidden" name="id" value={subject.id} />
									<input type="hidden" name="active" value={String(!subject.active)} />
									<span class="w-24 text-right font-semibold" aria-hidden="true">
										{subject.active ? m.status_active() : m.subject_off()}
									</span>
									<!-- Saved right away; it only moves once that worked. -->
									<Switch
										type="submit"
										aria-label={m.subject_switch_label({ subject: subject.label })}
										disabled={switching === subject.id}
										bind:checked={() => subject.active, () => {}}
									/>
								</form>
							</div>
						</li>
					{/each}
				</ul>
			</Card.Content>
		</Card.Root>
	</div>
</div>

<Dialog.Root bind:open={renaming}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>{m.subject_rename_title()}</Dialog.Title>
			<Dialog.Description>{m.subject_rename_text()}</Dialog.Description>
		</Dialog.Header>
		<form method="POST" action="?/save" novalidate class="flex flex-col gap-5" use:renameEnhance>
			<input type="hidden" name="__superform_id" value="rename-subject" />
			<input type="hidden" name="id" value={$renameForm.id} />
			<Field id="subject-rename" label={m.field_name()} error={errorText($renameErrors.label)}>
				{#snippet children(props)}
					<Input
						{...props}
						name="label"
						maxlength={SUBJECT_LABEL_MAX}
						autocomplete="off"
						bind:value={$renameForm.label}
					/>
				{/snippet}
			</Field>
			<Dialog.Footer>
				<Dialog.Close>
					{#snippet child({ props })}
						<Button variant="outline" {...props}>{m.cancel()}</Button>
					{/snippet}
				</Dialog.Close>
				<Button type="submit" disabled={$renameSending}>
					{$renameSending ? m.sending() : m.subject_rename()}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
