<script lang="ts">
	import BellIcon from '@lucide/svelte/icons/bell';
	import { enhance, type SubmitFunction } from '$app/forms';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';

	/** Mails the tutors about the request now; asks first, since many get a mail. */
	let { sending, submit }: { sending: boolean; submit: SubmitFunction } = $props();

	let open = $state(false);
	// Closes the dialog once the page has the answer.
	const send: SubmitFunction = async (input) => {
		const after = await submit(input);
		return async (result) => {
			open = false;
			await after?.(result);
		};
	};
</script>

<AlertDialog.Root bind:open>
	<AlertDialog.Trigger class={buttonVariants({ variant: 'outline' })}>
		<BellIcon />{m.request_remind()}
	</AlertDialog.Trigger>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.request_remind_title()}</AlertDialog.Title>
			<AlertDialog.Description>{m.request_remind_text()}</AlertDialog.Description>
		</AlertDialog.Header>
		<form method="POST" action="?/remind" use:enhance={send}>
			<AlertDialog.Footer>
				<AlertDialog.Cancel>{m.cancel()}</AlertDialog.Cancel>
				<Button type="submit" disabled={sending}><BellIcon />{m.request_remind_submit()}</Button>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
