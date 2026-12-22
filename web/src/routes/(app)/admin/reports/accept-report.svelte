<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import { toast } from 'svelte-sonner';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import ChoiceCard from '#lib/components/choice-card.svelte';
	import MemberMessageField from '#lib/components/member-message-field.svelte';
	import Picker from '#lib/components/picker.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { genderLabels } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import { likelyStudents, type ReviewReport } from '#lib/partnerships/report-review.js';
	import type { PickableStudent } from '#lib/students/student-picker.server.js';

	/**
	 * Accepting a report: which student is it? Nothing is picked at first - a new one by mistake would leave a
	 * duplicate, and the parents wouldn't see the partnership.
	 */
	let {
		report,
		students,
		open = $bindable()
	}: { report: ReviewReport; students: PickableStudent[]; open: boolean } = $props();

	let choice = $state('');
	let studentId = $state('');
	let missing = $state<'choice' | 'student' | null>(null);
	let sending = $state(false);

	const about = (s: PickableStudent) =>
		`${m.year_option({ year: s.year })} · ${s.owner ?? m.requests_owner_deleted()}`;
	const likely = $derived(likelyStudents(report, students));
	const { student, member } = $derived(report);
</script>

<Dialog.Header>
	<Dialog.Title>{m.report_accept_title()}</Dialog.Title>
	<Dialog.Description>
		{m.report_accept_text({ member: member.name, student: student.name })}
	</Dialog.Description>
</Dialog.Header>
<form
	method="POST"
	action="?/accept"
	class="flex flex-col gap-5"
	use:enhance={() => {
		sending = true;
		return async ({ result, update }) => {
			sending = false;
			if (result.type === 'failure' && result.data?.missing) {
				missing = result.data.missing as typeof missing;
				return;
			}
			open = false;
			if (result.type === 'success') toast.success(m.report_accepted({ name: member.name }));
			else if (result.type === 'failure') {
				toast.error(m.report_review_changed());
				// Show what it looks like now.
				await invalidateAll();
			}
			await update();
		};
	}}
>
	<input type="hidden" name="id" value={report.id} />
	<fieldset
		class="flex min-w-0 flex-col gap-3"
		aria-describedby={missing === 'choice' ? 'choice-error' : undefined}
		onchange={(event) => {
			choice = (event.target as HTMLInputElement).value;
			missing = null;
		}}
	>
		<legend class="mb-3 font-semibold">{m.report_accept_which()}</legend>
		{#each likely as suggestion (suggestion.id)}
			<ChoiceCard
				id="choice-{suggestion.id}"
				name="choice"
				value={suggestion.id}
				title={m.report_accept_existing({ name: suggestion.name })}
				description={about(suggestion)}
			/>
		{/each}
		<ChoiceCard
			id="choice-other"
			name="choice"
			value="other"
			title={likely.length ? m.report_accept_other() : m.report_accept_pick()}
			description={m.report_accept_other_text()}
		/>
		<ChoiceCard
			id="choice-new"
			name="choice"
			value="new"
			title={m.report_accept_new()}
			description={m.report_accept_new_text({
				name: student.name,
				year: student.year,
				gender: genderLabels[report.gender]()
			})}
		/>
	</fieldset>
	{#if choice === 'other'}
		<Picker
			id="student"
			name="student_id"
			label={m.requests_student()}
			title={m.student_picker_title()}
			searchLabel={m.student_picker_search()}
			items={students.map((s) => ({ id: s.id, name: s.name, about: about(s) }))}
			bind:value={
				() => studentId,
				(id) => {
					studentId = id;
					missing = null;
				}
			}
			error={missing === 'student' ? m.error_required() : null}
		/>
	{/if}
	{#if missing === 'choice'}
		<p id="choice-error" role="alert" class="font-semibold text-destructive-text">
			{m.report_accept_missing()}
		</p>
	{/if}
	<MemberMessageField hint={m.member_message_hint_accept()} />
	<Dialog.Footer>
		<Dialog.Close>
			{#snippet child({ props })}
				<Button variant="outline" {...props}>{m.cancel()}</Button>
			{/snippet}
		</Dialog.Close>
		<Button type="submit" disabled={sending}><CheckIcon />{m.accept()}</Button>
	</Dialog.Footer>
</form>
