<script lang="ts">
	import LockIcon from '@lucide/svelte/icons/lock';
	import { enhance, type SubmitFunction } from '$app/forms';
	import ChoiceCard from '#lib/components/choice-card.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';

	/** Closing by hand: the admin says whether tutoring was found. `offers` are the running ones it declines. */
	let { offers, sending, submit }: { offers: number; sending: boolean; submit: SubmitFunction } =
		$props();

	let successful = $state<string>();
</script>

<AlertDialog.Root onOpenChange={() => (successful = undefined)}>
	<AlertDialog.Trigger class={buttonVariants({ variant: 'outline' })}>
		<LockIcon />{m.request_close()}
	</AlertDialog.Trigger>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.request_close_title()}</AlertDialog.Title>
			<AlertDialog.Description>
				{offers > 0 ? m.request_close_text_offers({ count: offers }) : m.request_close_text()}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form method="POST" action="?/close" class="flex flex-col gap-6" use:enhance={submit}>
			<fieldset
				class="grid gap-3"
				onchange={(e) => (successful = (e.target as HTMLInputElement).value)}
			>
				<legend class="mb-3 font-semibold">{m.request_close_question()}</legend>
				<ChoiceCard
					id="close-yes"
					name="successful"
					value="yes"
					title={m.request_close_yes()}
					description={m.request_close_yes_text()}
				/>
				<ChoiceCard
					id="close-no"
					name="successful"
					value="no"
					title={m.request_close_no()}
					description={m.request_close_no_text()}
				/>
			</fieldset>
			<AlertDialog.Footer>
				<AlertDialog.Cancel>{m.cancel()}</AlertDialog.Cancel>
				<Button type="submit" disabled={sending || !successful}>
					<LockIcon />{m.request_close_submit()}
				</Button>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
