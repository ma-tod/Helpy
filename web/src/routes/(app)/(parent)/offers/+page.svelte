<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import XIcon from '@lucide/svelte/icons/x';
	import { toast } from 'svelte-sonner';
	import { enhance } from '$app/forms';
	import EmptyState from '#lib/components/empty-state.svelte';
	import HoursBlocks from '#lib/components/hours-blocks.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { firstName, formatHours, formatPrice } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { ForwardedOffer } from '#lib/server/offers.js';
	import OfferCard from './offer-card.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** The offer of the accept or decline dialog; kept after closing, so the dialog can fade out. */
	let pending = $state<{ offer: ForwardedOffer; action: 'accept' | 'decline' } | null>(null);
	let open = $state(false);

	function ask(offer: ForwardedOffer, action: 'accept' | 'decline') {
		pending = { offer, action };
		open = true;
	}
	let sending = $state(false);
</script>

<svelte:head><title>{m.nav_offers_for_me()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<PageHeader title={m.nav_offers_for_me()} intro={m.offers_intro()} />

	{#if data.offers.length === 0}
		<EmptyState title={m.offers_empty_title()} text={m.offers_empty_text()} />
	{:else}
		<div class="grid grid-cols-[repeat(auto-fit,minmax(min(400px,100%),1fr))] gap-5">
			{#each data.offers as offer (offer.id)}
				<OfferCard
					{offer}
					onaccept={() => ask(offer, 'accept')}
					ondecline={() => ask(offer, 'decline')}
				/>
			{/each}
		</div>
	{/if}
</div>

<AlertDialog.Root bind:open>
	<AlertDialog.Content>
		{#if pending}
			{@const { offer, action } = pending}
			{@const member = firstName(offer.member.name)}
			<AlertDialog.Header>
				<AlertDialog.Title>
					{action === 'accept'
						? m.offer_accept_title({ name: member })
						: m.offer_decline_title({ name: member })}
				</AlertDialog.Title>
				{#if action === 'accept'}
					<AlertDialog.Description>{m.offer_accept_intro()}</AlertDialog.Description>
				{:else}
					<AlertDialog.Description>{m.offer_decline_text()}</AlertDialog.Description>
				{/if}
			</AlertDialog.Header>
			{#if action === 'accept'}
				<div class="flex flex-col gap-3 rounded-xl bg-muted px-4 py-3.5">
					<ul class="flex flex-col gap-2.5">
						{#each offer.subjects as subject (subject.label)}
							<li class="flex flex-wrap items-center gap-3">
								<HoursBlocks hours={subject.hours} />
								<span>
									<strong class="font-heading font-bold">{subject.label}</strong>
									<span class="text-muted-foreground">
										{m.hours_per_week({ hours: formatHours(subject.hours) })}
									</span>
								</span>
							</li>
						{/each}
					</ul>
					<p>
						{offer.price === null
							? m.offer_accept_summary_no_price({
									member: offer.member.name,
									student: firstName(offer.student)
								})
							: m.offer_accept_summary({
									member: offer.member.name,
									student: firstName(offer.student),
									price: formatPrice(offer.price)
								})}
					</p>
				</div>
				<p class="text-pretty text-muted-foreground">{m.offer_accept_after({ name: member })}</p>
			{/if}
			<form
				method="POST"
				action="?/{action}"
				use:enhance={() => {
					const name = offer.member.name;
					sending = true;
					return async ({ result, update }) => {
						await update();
						sending = false;
						open = false;
						if (result.type === 'redirect') {
							toast.success(m.offer_accepted({ name }));
						} else if (result.type === 'success') {
							toast.success(m.offer_declined());
						} else if (result.type === 'failure') {
							toast.error(m.offer_changed());
						}
					};
				}}
			>
				<input type="hidden" name="id" value={offer.id} />
				<AlertDialog.Footer>
					<AlertDialog.Cancel>{m.back()}</AlertDialog.Cancel>
					<Button
						type="submit"
						variant={action === 'accept' ? 'default' : 'destructive'}
						disabled={sending}
					>
						{#if action === 'accept'}<CheckIcon />{m.offer_accept_confirm()}{:else}<XIcon
							/>{m.offer_decline_confirm()}{/if}
					</Button>
				</AlertDialog.Footer>
			</form>
		{/if}
	</AlertDialog.Content>
</AlertDialog.Root>
