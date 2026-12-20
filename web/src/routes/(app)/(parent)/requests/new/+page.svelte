<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import Alert from '#lib/components/alert.svelte';
	import BackLink from '#lib/components/back-link.svelte';
	import ChoiceCard from '#lib/components/choice-card.svelte';
	import NextSteps from '#lib/components/next-steps.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import RequestFields from '#lib/requests/request-fields.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const superform = superForm(data.form, {
		dataType: 'form',
		onResult({ result }) {
			if (result.type === 'redirect') toast.success(m.request_sent());
		}
	});
	const { form, errors, message, submitting, enhance } = superform;

	const steps = [
		{ title: m.request_next_1(), text: m.request_next_1_text() },
		{ title: m.request_next_2() },
		{ title: m.request_next_3() },
		{ title: m.request_next_4() }
	];
</script>

<svelte:head><title>{m.request_new_title()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={resolve('/(app)/(parent)/requests')} label={m.nav_my_requests()} />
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

				<RequestFields {superform} subjects={data.subjects} />

				<div class="flex flex-wrap items-center gap-3 max-desktop:*:w-full">
					<Button type="submit" disabled={$submitting}>
						{$submitting ? m.sending() : m.request_submit()}
					</Button>
					<Button variant="ghost" href={resolve('/(app)/(parent)/requests')}>{m.cancel()}</Button>
				</div>
			</form>

			<NextSteps {steps} />
		</div>
	{/if}
</div>
