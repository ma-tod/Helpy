<script lang="ts">
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import { toast } from 'svelte-sonner';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import CheckInput from '#lib/components/check-input.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';

	/** The delete button with its dialog; the admin picks which of the account's students go too (none at first). */
	let {
		name,
		isTutor,
		students
	}: {
		name: string;
		isTutor: boolean;
		students: {
			id: string;
			name: string;
			year: number;
			openRequests: number;
			activePartnerships: number;
		}[];
	} = $props();

	let open = $state(false);
	let deleting = $state(false);

	/** "Year 7, 1 open request, 2 partnerships" */
	const about = (s: (typeof students)[number]) =>
		[
			m.year_option({ year: s.year }),
			s.openRequests > 0 && m.students_open_requests({ count: s.openRequests }),
			s.activePartnerships > 0 && m.students_partnerships({ count: s.activePartnerships })
		]
			.filter(Boolean)
			.join(', ');
</script>

<AlertDialog.Root bind:open>
	<AlertDialog.Trigger class={buttonVariants({ variant: 'destructive-outline' })}>
		<Trash2Icon />{m.delete()}
	</AlertDialog.Trigger>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.account_delete_title({ name })}</AlertDialog.Title>
			<AlertDialog.Description>
				{isTutor ? m.account_delete_text_tutor() : m.account_delete_text()}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form
			method="POST"
			action="?/delete"
			class="flex flex-col gap-6"
			use:enhance={() => {
				deleting = true;
				return async ({ result, update }) => {
					if (result.type === 'redirect') toast.success(m.account_deleted({ name }));
					if (result.type === 'failure') {
						toast.error(m.account_delete_failed());
						open = false;
						// Show what it looks like now.
						await invalidateAll();
					}
					await update();
					deleting = false;
				};
			}}
		>
			{#if students.length > 0}
				<fieldset class="min-w-0" aria-describedby="delete-students-hint">
					<legend class="mb-3 font-semibold">{m.account_delete_students()}</legend>
					<div class="flex max-h-72 flex-col gap-4 overflow-y-auto rounded-xl bg-muted p-4">
						{#each students as student (student.id)}
							<label class="flex cursor-pointer items-start gap-3">
								<CheckInput name="students" value={student.id} />
								<span class="flex min-w-0 flex-col">
									<span class="font-bold break-words">{student.name}</span>
									<span class="text-[15px] text-muted-foreground">{about(student)}</span>
								</span>
							</label>
						{/each}
					</div>
					<p id="delete-students-hint" class="mt-3 text-muted-foreground">
						{m.account_delete_students_hint()}
					</p>
				</fieldset>
			{/if}
			<AlertDialog.Footer>
				<AlertDialog.Cancel>{m.cancel()}</AlertDialog.Cancel>
				<Button type="submit" variant="destructive" disabled={deleting}>
					<Trash2Icon />{m.account_delete()}
				</Button>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
