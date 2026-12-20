<script lang="ts">
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import { toast } from 'svelte-sonner';
	import { enhance } from '$app/forms';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';

	/** The delete button of a request's page with its dialog; posts to the page's `delete` action. */
	let deleting = $state(false);
</script>

<AlertDialog.Root>
	<AlertDialog.Trigger class={buttonVariants({ variant: 'destructive-outline' })}>
		<Trash2Icon />{m.delete()}
	</AlertDialog.Trigger>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.request_delete_title()}</AlertDialog.Title>
			<AlertDialog.Description>{m.request_delete_text()}</AlertDialog.Description>
		</AlertDialog.Header>
		<form
			method="POST"
			action="?/delete"
			use:enhance={() => {
				deleting = true;
				return async ({ result, update }) => {
					if (result.type === 'redirect') toast.success(m.request_deleted());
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
