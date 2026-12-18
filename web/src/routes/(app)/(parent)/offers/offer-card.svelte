<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import XIcon from '@lucide/svelte/icons/x';
	import Avatar from '#lib/components/avatar.svelte';
	import HoursBlocks from '#lib/components/hours-blocks.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { firstName, formatHours, formatPrice } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { ForwardedOffer } from '#lib/server/offers.js';

	let {
		offer,
		onaccept,
		ondecline
	}: { offer: ForwardedOffer; onaccept: () => void; ondecline: () => void } = $props();
</script>

<Card.Root size="sm">
	<Card.Content class="h-full gap-5">
		<div class="flex items-start gap-4">
			<Avatar name={offer.member.name} size="lg" />
			<div class="flex min-w-0 flex-col gap-1">
				<h2 class="font-heading text-xl leading-snug font-bold">{offer.member.name}</h2>
				{#if offer.member.bio}
					<p class="text-pretty text-muted-foreground">{offer.member.bio}</p>
				{/if}
			</div>
		</div>
		<ul class="flex flex-col gap-2.5 border-t pt-5">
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
		<dl class="grid grid-cols-2 gap-4">
			<div class="flex flex-col gap-0.5">
				<dt class="text-[15px] text-muted-foreground">{m.offer_for()}</dt>
				<dd class="font-bold">{firstName(offer.student)}</dd>
			</div>
			{#if offer.price !== null}
				<div class="flex flex-col gap-0.5">
					<dt class="text-[15px] text-muted-foreground">{m.offer_price()}</dt>
					<dd class="font-bold">{m.price_per_hour({ price: formatPrice(offer.price) })}</dd>
				</div>
			{/if}
		</dl>
		{#if offer.message}
			<div class="flex flex-col gap-1 rounded-xl bg-muted px-4 py-3">
				<span class="text-[15px] text-muted-foreground">{m.offer_message()}</span>
				<p class="text-pretty whitespace-pre-line">{offer.message}</p>
			</div>
		{/if}
		<div class="mt-auto grid grid-cols-2 gap-3">
			<Button aria-label={m.offer_accept_label({ name: offer.member.name })} onclick={onaccept}>
				<CheckIcon />{m.accept()}
			</Button>
			<Button
				variant="outline"
				aria-label={m.offer_decline_label({ name: offer.member.name })}
				onclick={ondecline}
			>
				<XIcon />{m.decline()}
			</Button>
		</div>
	</Card.Content>
</Card.Root>
