<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import XIcon from '@lucide/svelte/icons/x';
	import { toast } from 'svelte-sonner';
	import { enhance, type SubmitFunction } from '$app/forms';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import { firstName, formatDate } from '#lib/format.js';
	import { roleLabel } from '#lib/navigation.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { AccountRow } from '#lib/account/account-list.js';

	/** Approve or decline a waiting account, or approve a declined one after all. Nothing once approved. */
	let { person }: { person: AccountRow } = $props();

	const name = $derived(firstName(person.name));
	const waiting = $derived(person.approval === 'pending');
	let open = $state(false);
	let sending = $state(false);

	function submit(success: string): SubmitFunction {
		return () => {
			sending = true;
			return async ({ result, update }) => {
				sending = false;
				open = false;
				if (result.type === 'success') toast.success(success);
				else if (result.type === 'failure') toast.error(m.account_decide_failed());
				await update();
			};
		};
	}
</script>

{#if person.approval !== 'approved'}
	<section
		aria-labelledby="decision-title"
		class={[
			'flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-2xl p-5 desktop:px-6',
			waiting ? 'bg-primary' : 'border bg-card'
		]}
	>
		<div class="flex min-w-0 flex-col gap-1">
			<h2 id="decision-title" class="font-heading text-[21px] font-extrabold">
				{waiting ? m.account_decide_title({ name }) : m.account_declined_title({ name })}
			</h2>
			<p>
				{waiting
					? m.account_decide_text({
							date: formatDate(person.createdAt),
							role: roleLabel[person.role]()
						})
					: m.account_declined_text()}
			</p>
		</div>
		<div class="flex flex-wrap gap-3">
			{#if waiting}
				<AlertDialog.Root bind:open>
					<AlertDialog.Trigger class={buttonVariants({ variant: 'outline' })}>
						<XIcon />{m.account_decline()}
					</AlertDialog.Trigger>
					<AlertDialog.Content>
						<AlertDialog.Header>
							<AlertDialog.Title>
								{m.account_decline_title({ name: person.name })}
							</AlertDialog.Title>
							<AlertDialog.Description>
								{m.account_decline_text({ name })}
							</AlertDialog.Description>
						</AlertDialog.Header>
						<form
							method="POST"
							action="?/decline"
							use:enhance={submit(m.account_decline_done({ name }))}
						>
							<AlertDialog.Footer>
								<AlertDialog.Cancel>{m.cancel()}</AlertDialog.Cancel>
								<Button type="submit" variant="destructive" disabled={sending}>
									{m.account_decline()}
								</Button>
							</AlertDialog.Footer>
						</form>
					</AlertDialog.Content>
				</AlertDialog.Root>
			{/if}
			<form method="POST" action="?/approve" use:enhance={submit(m.account_approve_done({ name }))}>
				<Button type="submit" variant={waiting ? 'dark' : 'outline'} disabled={sending}>
					<CheckIcon />{waiting ? m.account_approve() : m.account_approve_after_all()}
				</Button>
			</form>
		</div>
	</section>
{/if}
