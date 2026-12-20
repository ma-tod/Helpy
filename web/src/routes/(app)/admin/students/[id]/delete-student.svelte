<script lang="ts">
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import { toast } from 'svelte-sonner';
	import { enhance } from '$app/forms';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import { deleteText, type StudentSummary } from '#lib/students/summary.js';

	/** Says first what goes with the student: every request and partnership, running or not. */
	let { name, summary }: { name: string; summary: StudentSummary } = $props();

	let deleting = $state(false);
</script>

<AlertDialog.Root>
	<AlertDialog.Trigger class={buttonVariants({ variant: 'destructive-outline' })}>
		<Trash2Icon />{m.delete()}
	</AlertDialog.Trigger>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.students_delete_title({ name })}</AlertDialog.Title>
			<AlertDialog.Description>
				{deleteText(summary)}
				{#if summary.activePartnerships > 0}{m.admin_student_delete_active()}{/if}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form
			method="POST"
			action="?/delete"
			use:enhance={() => {
				deleting = true;
				return async ({ result, update }) => {
					if (result.type === 'redirect') toast.success(m.students_deleted({ name }));
					await update();
					deleting = false;
				};
			}}
		>
			<AlertDialog.Footer>
				<AlertDialog.Cancel>{m.keep()}</AlertDialog.Cancel>
				<Button type="submit" variant="destructive" disabled={deleting}>{m.delete()}</Button>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
