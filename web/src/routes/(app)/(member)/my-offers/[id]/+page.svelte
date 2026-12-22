<script lang="ts">
	import InfoIcon from '@lucide/svelte/icons/info';
	import ShrinkIcon from '@lucide/svelte/icons/shrink';
	import { resolve } from '$app/paths';
	import BackLink from '#lib/components/back-link.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import Timeline from '#lib/components/timeline.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatDate, formatHours, formatList, formatPrice } from '#lib/format.js';
	import { offerStatus } from '#lib/offers/my-offer.js';
	import { m } from '#lib/paraglide/messages.js';
	import OfferChangeForm from '../offer-change-form.svelte';
	import type { PageProps } from './$types';
	import { studentLine } from '#lib/requests/request-student.js';

	let { data }: PageProps = $props();

	const offer = $derived(data.offer);
	const title = $derived(
		m.my_offer_title({ subjects: formatList(offer.subjects.map((s) => s.label)) })
	);
</script>

<svelte:head><title>{title} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={resolve('/(app)/(member)/my-offers')} label={m.nav_my_offers()} />
		<PageHeader {title}>
			{#snippet actions()}
				<OfferChangeForm id={offer.id} status={offer.status} withdraw />
				{#if offer.partnership}
					<Button
						variant="outline"
						href={resolve('/(app)/partnerships/[id]', { id: offer.partnership.id })}
					>
						{m.request_to_partnership()}
					</Button>
				{/if}
			{/snippet}
		</PageHeader>
	</div>

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_340px]">
		<div class="flex flex-col gap-5">
			<Card.Root>
				<Card.Content class="gap-5">
					<div class="flex flex-col items-start gap-4">
						<StatusBadge status={offerStatus(offer.status)} />
						<SubjectHoursList subjects={offer.subjects} />
					</div>
					{#if data.notice}
						<div
							class={[
								'flex gap-3 rounded-xl px-4 py-3.5',
								data.notice.kind === 'shrunk' ? 'bg-primary-soft' : 'bg-muted'
							]}
						>
							{#if data.notice.kind === 'shrunk'}
								<ShrinkIcon class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
								<p>
									<strong class="block">{m.my_offer_shrunk_title()}</strong>
									{m.my_offer_shrunk_text({
										taken: formatHours(data.notice.taken),
										before: formatHours(data.notice.before),
										after: formatHours(data.notice.after)
									})}
								</p>
							{:else}
								<InfoIcon class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
								<p>
									{data.notice.kind === 'request_closed'
										? m.my_offer_request_closed()
										: m.my_offer_declined_automatically()}
								</p>
							{/if}
						</div>
					{/if}
					<dl class="grid gap-4 border-b pb-5 sm:grid-cols-2">
						<div class="flex flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.offer_price()}</dt>
							<dd class="font-bold">
								{offer.price
									? m.price_per_hour({ price: formatPrice(offer.price) })
									: m.my_offer_no_price()}
							</dd>
						</div>
						<div class="flex flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.my_offer_created()}</dt>
							<dd class="font-bold">{formatDate(offer.createdAt)}</dd>
						</div>
					</dl>
					<div class="flex flex-col gap-2">
						<h2 class="font-heading text-xl font-bold">{m.my_offer_your_message()}</h2>
						<p class="text-pretty whitespace-pre-line">
							{offer.message || m.my_offer_no_message()}
						</p>
					</div>
				</Card.Content>
			</Card.Root>

			{#if data.request}
				<Card.Root>
					<Card.Header><Card.Title>{m.offer_the_request()}</Card.Title></Card.Header>
					<Card.Content class="gap-4">
						{#if data.request.student}
							<p class="font-semibold">{studentLine(data.request.student)}</p>
						{/if}
						<SubjectHoursList
							subjects={data.request.subjects}
							detail={(hours: string) => m.find_hours_open({ hours })}
						/>
						{#if data.request.info}
							<p class="text-pretty">{data.request.info}</p>
						{/if}
					</Card.Content>
				</Card.Root>
			{/if}
		</div>

		<Timeline entries={data.timeline} />
	</div>
</div>
