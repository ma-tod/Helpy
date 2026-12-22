<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
	import HandshakeIcon from '@lucide/svelte/icons/handshake';
	import InfoIcon from '@lucide/svelte/icons/info';
	import SendIcon from '@lucide/svelte/icons/send';
	import ShrinkIcon from '@lucide/svelte/icons/shrink';
	import XIcon from '@lucide/svelte/icons/x';
	import type { Component, Snippet } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/avatar.svelte';
	import MemberMessageField from '#lib/components/member-message-field.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import {
		firstName,
		formatDate,
		formatHours,
		formatPrice,
		formatSubjectHours
	} from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import { ACTIVE_OFFER } from './my-offer.js';
	import {
		acceptEffects,
		reviewStatus,
		stillFits,
		type OfferGroup,
		type ReviewOffer,
		type ReviewRequest
	} from './review.js';

	/**
	 * Offers for an admin to forward, accept or decline, grouped by request. Posts to the page's `reviewActions`.
	 * `all` are the offers accepting one may affect, also those not shown.
	 */
	let {
		groups,
		all,
		heading
	}: { groups: OfferGroup[]; all: ReviewOffer[]; heading?: Snippet<[ReviewRequest]> } = $props();

	/** The offer of the dialog; kept after closing, so the dialog can fade out. */
	let asked = $state.raw<{
		offer: ReviewOffer;
		request: ReviewRequest;
		action: 'forward' | 'accept' | 'decline';
		effects: ReturnType<typeof acceptEffects>;
	} | null>(null);
	let open = $state(false);
	let sending = $state(false);
	let memberMessage = $state('');

	function ask(
		offer: ReviewOffer,
		request: ReviewRequest,
		action: 'forward' | 'accept' | 'decline'
	) {
		// Worked out now: the data behind it changes before the dialog is gone.
		asked = { offer, request, action, effects: acceptEffects(offer, request, all) };
		// Accepting a forwarded offer starts with the text written then; a new one replaces it.
		memberMessage = action === 'accept' ? offer.memberMessage : '';
		open = true;
	}

	function submit(success: string): SubmitFunction {
		return () => {
			sending = true;
			return async ({ result, update }) => {
				open = false;
				if (result.type === 'success') toast.success(success);
				else if (result.type === 'failure') {
					toast.error(m.review_changed());
					// Show what it looks like now.
					await invalidateAll();
				}
				await update();
				sending = false;
			};
		};
	}

	/** Below the tutor's name: where the offer stands. */
	function about(offer: ReviewOffer, request: ReviewRequest): string {
		const date = formatDate(offer.respondedAt ?? offer.createdAt);
		switch (offer.status) {
			case 'pending':
				return m.review_sent({ date });
			case 'forwarded':
				return m.review_waits_for({ name: request.owner ?? m.requests_owner_deleted() });
			case 'accepted':
				return m.review_accepted({ date });
			case 'withdrawn':
				return m.my_offer_text_withdrawn({ date });
			default:
				return m.my_offer_text_declined({ date });
		}
	}

	const hours = (value: number) => m.hours_short({ hours: formatHours(value) });
	const who = (offer: ReviewOffer, subjects = offer.subjects) =>
		`${offer.member.name}, ${formatSubjectHours(subjects)}`;
</script>

{#snippet card(offer: ReviewOffer, request: ReviewRequest)}
	{@const name = offer.member.name}
	{@const active = ACTIVE_OFFER.has(offer.status)}
	{@const fits = stillFits(offer, request)}
	{@const forward = offer.status === 'pending' && request.forwardable && fits}
	<article class="flex flex-col gap-4 rounded-2xl border bg-card p-5 desktop:p-6">
		<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
			<div class="flex min-w-0 items-center gap-3.5">
				<Avatar {name} />
				<div class="min-w-0">
					<h3 class="font-heading text-lg leading-snug font-bold break-words">
						<a
							class="text-foreground hover:underline"
							href={resolve('/(app)/admin/[list]/[id]', { list: 'tutors', id: offer.member.id })}
						>
							{name}
						</a>
					</h3>
					<p class="text-[15px] text-muted-foreground">{about(offer, request)}</p>
				</div>
			</div>
			<StatusBadge status={reviewStatus(offer.status)} />
		</div>
		<div class="grid gap-x-6 gap-y-3 desktop:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
			<div class="flex flex-col gap-2.5">
				<SubjectHoursList subjects={offer.subjects} ended={!active} />
				<strong>
					{offer.price
						? m.price_per_hour({ price: formatPrice(offer.price) })
						: m.my_offer_no_price()}
				</strong>
			</div>
			{#if offer.message}
				<p class="text-pretty break-words whitespace-pre-line">{offer.message}</p>
			{/if}
		</div>
		{#if active}
			{#if !fits || !request.forwardable}
				<p class="flex gap-3 rounded-xl bg-muted px-4 py-3.5">
					<InfoIcon class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
					{#if !fits}
						{m.review_no_longer_fits()}
					{:else if request.owner === null}
						{m.review_owner_deleted()}
					{:else}
						{m.review_owner_admin()}
					{/if}
				</p>
			{/if}
			<div class="flex flex-wrap items-center gap-2">
				{#if forward}
					<Button
						size="sm"
						aria-label={m.review_forward_label({ name })}
						onclick={() => ask(offer, request, 'forward')}
					>
						<SendIcon />{m.review_forward()}
					</Button>
				{/if}
				{#if fits}
					<Button
						variant={offer.status === 'forwarded' || forward ? 'outline' : 'default'}
						size="sm"
						aria-label={m.offer_accept_label({ name })}
						onclick={() => ask(offer, request, 'accept')}
					>
						<CheckIcon />{offer.status === 'forwarded' ? m.review_accept_myself() : m.accept()}
					</Button>
				{/if}
				<Button
					variant="ghost"
					size="sm"
					aria-label={m.offer_decline_label({ name })}
					onclick={() => ask(offer, request, 'decline')}
				>
					<XIcon />{m.decline()}
				</Button>
			</div>
		{/if}
	</article>
{/snippet}

{#snippet effect(Icon: Component, title: string, lines: string[])}
	<li class="flex gap-3.5">
		<Icon class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
		<div class="min-w-0 break-words">
			<strong>{title}</strong>
			{#each lines as line, i (i)}
				<p class="text-muted-foreground">{line}</p>
			{/each}
		</div>
	</li>
{/snippet}

{#each groups as { request, offers } (request.id)}
	<section class="flex flex-col gap-3.5">
		{@render heading?.(request)}
		{#each offers as offer (offer.id)}
			{@render card(offer, request)}
		{/each}
	</section>
{/each}

<AlertDialog.Root bind:open>
	<AlertDialog.Content>
		{#if asked}
			{@const { offer, request, action, effects } = asked}
			{@const name = firstName(offer.member.name)}
			<AlertDialog.Header>
				<AlertDialog.Title>
					{action === 'forward'
						? m.review_forward_title({ name })
						: action === 'accept'
							? m.offer_accept_title({ name })
							: m.offer_decline_title({ name })}
				</AlertDialog.Title>
				<AlertDialog.Description>
					{#if action === 'forward'}
						{m.review_forward_text({ name: request.owner ?? '' })}
					{:else if action === 'decline'}
						{m.review_decline_text({ name })}
					{:else if request.forwardable}
						{m.review_accept_for({ name: request.owner ?? '' })}
					{:else}
						{m.review_accept_text()}
					{/if}
				</AlertDialog.Description>
			</AlertDialog.Header>
			{#if action === 'accept'}
				<ul class="flex flex-col gap-4 rounded-xl bg-muted px-4 py-3.5">
					{@render effect(HandshakeIcon, m.review_effect_partnership(), [
						m.review_effect_pair({ member: offer.member.name, student: request.student }),
						formatSubjectHours(offer.subjects) +
							(offer.price ? `, ${m.price_per_hour({ price: formatPrice(offer.price) })}` : '')
					])}
					{#if effects.closes}
						{@render effect(ClipboardListIcon, m.review_effect_closed(), [
							m.review_effect_closed_text()
						])}
					{:else}
						{@render effect(
							ClipboardListIcon,
							m.review_effect_hours(),
							effects.hours.map((s) =>
								s.after === s.before
									? m.review_effect_hours_same({ subject: s.label, hours: hours(s.before) })
									: m.review_effect_hours_less({
											subject: s.label,
											before: hours(s.before),
											after: hours(s.after)
										})
							)
						)}
					{/if}
					{#if effects.shrunk.length}
						{@render effect(
							ShrinkIcon,
							m.review_effect_shrunk({ count: effects.shrunk.length }),
							effects.shrunk.map((s) =>
								m.review_effect_shrunk_to({
									member: s.offer.member.name,
									subjects: formatSubjectHours(s.subjects)
								})
							)
						)}
					{/if}
					{#if effects.declined.length}
						{@render effect(
							XIcon,
							m.review_effect_declined({ count: effects.declined.length }),
							effects.declined.map((o) => who(o))
						)}
					{/if}
				</ul>
			{/if}
			<form
				method="POST"
				action="?/{action}"
				use:enhance={(input) =>
					submit(
						action === 'forward'
							? m.review_forwarded({ name: request.owner ?? '' })
							: action === 'accept'
								? m.review_accepted_done({ name: offer.member.name })
								: m.offer_declined()
					)(input)}
				class="flex flex-col gap-5"
			>
				<input type="hidden" name="id" value={offer.id} />
				{#if action !== 'decline'}
					<MemberMessageField
						bind:value={memberMessage}
						hint={action === 'forward'
							? m.member_message_hint_forward()
							: m.member_message_hint_accept()}
					/>
				{/if}
				<AlertDialog.Footer>
					<AlertDialog.Cancel>{m.cancel()}</AlertDialog.Cancel>
					<Button
						type="submit"
						variant={action === 'decline' ? 'destructive' : 'default'}
						disabled={sending}
					>
						{#if action === 'forward'}<SendIcon />{m.review_forward()}
						{:else if action === 'accept'}<CheckIcon />{m.accept()}
						{:else}<XIcon />{m.decline()}{/if}
					</Button>
				</AlertDialog.Footer>
			</form>
		{/if}
	</AlertDialog.Content>
</AlertDialog.Root>
