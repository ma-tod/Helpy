<script lang="ts">
	import InfoIcon from '@lucide/svelte/icons/info';
	import { resolve } from '$app/paths';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatDate, formatList, formatPrice } from '#lib/format.js';
	import { offerStatus, type MyOffer } from '#lib/offers/my-offer.js';
	import { m } from '#lib/paraglide/messages.js';
	import OfferChangeForm from './offer-change-form.svelte';

	let { offer }: { offer: MyOffer } = $props();

	const subjectNames = $derived(formatList(offer.subjects.map((s) => s.label)));
	const text = $derived.by(() => {
		switch (offer.status) {
			case 'pending':
				return m.my_offer_text_pending();
			case 'forwarded':
				return m.my_offer_text_forwarded();
			case 'accepted':
				return offer.partnership
					? m.my_offer_text_accepted({ student: offer.partnership.student })
					: m.my_offer_text_accepted_plain();
			case 'withdrawn':
				return m.my_offer_text_withdrawn({
					date: formatDate(offer.respondedAt ?? offer.createdAt)
				});
			default:
				return m.my_offer_text_declined({ date: formatDate(offer.respondedAt ?? offer.createdAt) });
		}
	});
</script>

<Card.Root size="sm">
	<Card.Content class="h-full gap-[18px]">
		<div class="flex flex-col items-start gap-4">
			<StatusBadge status={offerStatus(offer.status)} />
			<SubjectHoursList subjects={offer.subjects} />
		</div>
		<p class="text-pretty text-muted-foreground">{text}</p>
		{#if offer.status === 'withdrawn'}
			<p class="flex gap-3 rounded-xl bg-muted px-4 py-3.5">
				<InfoIcon class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
				{m.my_offer_resubmit_hint()}
			</p>
		{/if}
		<div class="mt-auto flex flex-wrap items-center justify-between gap-3">
			<strong>{offer.price ? m.price_per_hour({ price: formatPrice(offer.price) }) : ''}</strong>
			<div class="flex flex-wrap items-center gap-2">
				<OfferChangeForm id={offer.id} status={offer.status} size="sm" />
				{#if offer.status === 'accepted' && offer.partnership}
					<Button
						variant="outline"
						size="sm"
						href={resolve('/(app)/partnerships/[id]', { id: offer.partnership.id })}
					>
						{m.request_to_partnership()}
					</Button>
				{:else}
					<Button
						variant="outline"
						size="sm"
						href={resolve('/(app)/(member)/my-offers/[id]', { id: offer.id })}
						aria-label="{m.view()}: {subjectNames}"
					>
						{m.view()}
					</Button>
				{/if}
			</div>
		</div>
	</Card.Content>
</Card.Root>
