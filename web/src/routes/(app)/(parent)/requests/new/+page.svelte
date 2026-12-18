<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import Alert from '#lib/components/alert.svelte';
	import BackLink from '#lib/components/back-link.svelte';
	import ChoiceCard from '#lib/components/choice-card.svelte';
	import Field from '#lib/components/field.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import SubjectHoursRow from '#lib/components/subject-hours-row.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { HOURS_MIN, INFO_MAX, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const { form, errors, message, submitting, enhance } = superForm(data.form, {
		dataType: 'form',
		onResult({ result }) {
			if (result.type === 'redirect') toast.success(m.request_sent());
		}
	});

	function addSubject() {
		$form.subject_ids = [...$form.subject_ids, ''];
		$form.hours = [...$form.hours, HOURS_MIN];
	}

	function removeSubject(index: number) {
		$form.subject_ids = $form.subject_ids.filter((_, i) => i !== index);
		$form.hours = $form.hours.filter((_, i) => i !== index);
	}

	const steps = [
		[m.request_next_1, m.request_next_1_text],
		[m.request_next_2],
		[m.request_next_3],
		[m.request_next_4]
	];
</script>

<svelte:head><title>{m.request_new_title()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={resolve('/(app)/(parent)/students')} label={m.nav_my_students()} />
		<PageHeader title={m.request_new_title()} />
	</div>

	{#if data.students.length === 0}
		<Alert title={m.request_no_students()}>
			<a href={resolve('/(app)/(parent)/students')} class="underline underline-offset-2">
				{m.students_add()}
			</a>
		</Alert>
	{:else}
		<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_290px]">
			<form method="POST" novalidate class="flex flex-col gap-5" use:enhance>
				{#if $message === 'changed'}
					<Alert tone="error" title={m.form_changed()} />
				{/if}

				<Card.Root>
					<Card.Header><Card.Title>{m.request_for_whom()}</Card.Title></Card.Header>
					<Card.Content>
						<fieldset
							class="grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-3"
							aria-describedby={$errors.student_id ? 'student-error' : undefined}
							onchange={(e) => ($form.student_id = (e.target as HTMLInputElement).value)}
						>
							<legend class="sr-only">{m.request_for_whom()}</legend>
							{#each data.students as student (student.id)}
								<ChoiceCard
									id="student-{student.id}"
									name="student_id"
									value={student.id}
									title={student.name}
									description={m.year_option({ year: student.year })}
									checked={$form.student_id === student.id}
								/>
							{/each}
						</fieldset>
						{#if $errors.student_id}
							<p id="student-error" class="font-semibold text-destructive-text">
								{errorText($errors.student_id)}
							</p>
						{/if}
					</Card.Content>
				</Card.Root>

				<Card.Root>
					<Card.Header><Card.Title>{m.request_subjects()}</Card.Title></Card.Header>
					<Card.Content class="gap-3">
						{#each $form.subject_ids, i (i)}
							<SubjectHoursRow
								id="subject-{i}"
								subjects={data.subjects}
								bind:subjectId={$form.subject_ids[i]}
								bind:hours={$form.hours[i]}
								error={errorText($errors.subject_ids?.[i])}
								onremove={$form.subject_ids.length > 1 ? () => removeSubject(i) : undefined}
							/>
						{/each}
						{#if $errors.subject_ids?._errors}
							<p class="font-semibold text-destructive-text">
								{errorText($errors.subject_ids._errors)}
							</p>
						{/if}
						<div>
							<Button variant="outline" size="sm" onclick={addSubject}>
								<PlusIcon />{m.add_subject()}
							</Button>
						</div>
					</Card.Content>
				</Card.Root>

				<Card.Root>
					<Card.Header><Card.Title>{m.request_info_title()}</Card.Title></Card.Header>
					<Card.Content>
						<Field
							id="public-info"
							label={m.request_info()}
							hint={m.request_info_hint({ count: $form.public_info.length, max: INFO_MAX })}
							error={errorText($errors.public_info)}
						>
							{#snippet children(props)}
								<Textarea
									{...props}
									name="public_info"
									maxlength={INFO_MAX}
									bind:value={$form.public_info}
								/>
							{/snippet}
						</Field>
					</Card.Content>
				</Card.Root>

				<div class="flex flex-wrap items-center gap-3 max-desktop:*:w-full">
					<Button type="submit" disabled={$submitting}>
						{$submitting ? m.sending() : m.request_submit()}
					</Button>
					<Button variant="ghost" href={resolve('/(app)/(parent)/students')}>{m.cancel()}</Button>
				</div>
			</form>

			<Card.Root size="sm">
				<Card.Header><Card.Title>{m.request_next_title()}</Card.Title></Card.Header>
				<Card.Content>
					<ol class="flex flex-col gap-5">
						{#each steps as [title, text], i (i)}
							<li class="flex gap-3.5">
								<span
									aria-hidden="true"
									class="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-muted font-heading font-extrabold"
								>
									{i + 1}
								</span>
								<span class="flex flex-col gap-0.5 pt-1">
									<strong class="leading-snug">{title()}</strong>
									{#if text}<span class="text-muted-foreground">{text()}</span>{/if}
								</span>
							</li>
						{/each}
					</ol>
				</Card.Content>
			</Card.Root>
		</div>
	{/if}
</div>
