<script lang="ts">
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import Undo2Icon from '@lucide/svelte/icons/undo-2';
	import { toast } from 'svelte-sonner';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * Actions on the tutor's own offer: edit (while pending), withdraw with a confirmation (only where `withdraw` is
	 * set, i.e. the detail page) or resubmit (once withdrawn). Posts to the page's `withdraw` / `resubmit` actions.
	 */
	let {
		id,
		status,
		withdraw = false,
		size = 'default'
	}: { id: string; status: string; withdraw?: boolean; size?: 'default' | 'sm' } = $props();

	let open = $state(false);
	let sending = $state(false);
	const submit =
		(action: 'withdraw' | 'resubmit'): SubmitFunction =>
		() => {
			sending = true;
			return async ({ result, update }) => {
				sending = false;
				open = false;
				if (result.type === 'success') {
					toast.success(action === 'resubmit' ? m.my_offer_resubmitted() : m.my_offer_withdrawn());
				} else if (result.type === 'failure') {
					toast.error(
						action === 'resubmit' ? m.my_offer_resubmit_failed() : m.my_offer_change_failed()
					);
				}
				await update();
			};
		};
</script>

{#if status === 'pending' || status === 'forwarded'}
	{#if withdraw}
		<AlertDialog.Root bind:open>
			<AlertDialog.Trigger class={buttonVariants({ variant: 'destructive-outline', size })}>
				<Undo2Icon />
				{m.my_offer_withdraw()}
			</AlertDialog.Trigger>
			<AlertDialog.Content>
				<AlertDialog.Header>
					<AlertDialog.Title>{m.my_offer_withdraw_title()}</AlertDialog.Title>
					<AlertDialog.Description>{m.my_offer_withdraw_text()}</AlertDialog.Description>
				</AlertDialog.Header>
				<form method="POST" action="?/withdraw" use:enhance={submit('withdraw')}>
					<input type="hidden" name="id" value={id} />
					<AlertDialog.Footer>
						<AlertDialog.Cancel>{m.keep()}</AlertDialog.Cancel>
						<Button type="submit" variant="destructive" disabled={sending}>
							{m.my_offer_withdraw()}
						</Button>
					</AlertDialog.Footer>
				</form>
			</AlertDialog.Content>
		</AlertDialog.Root>
	{/if}
	{#if status === 'pending'}
		<Button variant="outline" {size} href={resolve('/(app)/(member)/my-offers/[id]/edit', { id })}>
			<PencilIcon />
			{m.edit()}
		</Button>
	{/if}
{:else if status === 'withdrawn'}
	<form method="POST" action="?/resubmit" use:enhance={submit('resubmit')}>
		<input type="hidden" name="id" value={id} />
		<Button type="submit" variant="outline" {size} disabled={sending}>
			<Undo2Icon />
			{m.my_offer_resubmit()}
		</Button>
	</form>
{/if}
