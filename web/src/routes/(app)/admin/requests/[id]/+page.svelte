<script lang="ts">
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EyeOffIcon from '@lucide/svelte/icons/eye-off';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import { toast } from 'svelte-sonner';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import BackLink from '#lib/components/back-link.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import Timeline from '#lib/components/timeline.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { firstName, formatDate } from '#lib/format.js';
	import OfferReview from '#lib/offers/offer-review.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import DeleteRequest from '#lib/requests/delete-request.svelte';
	import CloseRequest from './close-request.svelte';
	import RemindTutors from './remind-tutors.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const request = $derived(data.request);
	const closed = $derived(request.state === 'closed');
	const title = $derived(m.request_title({ name: firstName(request.student.name) }));
	let sending = $state(false);

	function submit(success: string): SubmitFunction {
		return () => {
			sending = true;
			return async ({ result, update }) => {
				if (result.type === 'success') toast.success(success);
				else if (result.type === 'failure') {
					toast.error(m.request_changed_meanwhile());
					// Show what it looks like now.
					await invalidateAll();
				}
				await update();
				sending = false;
			};
		};
	}
</script>

<svelte:head><title>{title} · {m.app_name()}</title></svelte:head>

{#snippet actions()}
	<Button variant="outline" href={resolve('/(app)/admin/requests/[id]/edit', { id: request.id })}>
		<PencilIcon />{m.edit()}
	</Button>
	{#if request.state === 'open'}
		<form method="POST" action="?/hide" use:enhance={submit(m.request_hidden_done())}>
			<Button type="submit" variant="outline" disabled={sending}>
				<EyeOffIcon />{m.request_hide()}
			</Button>
		</form>
		<!-- Only public, open requests reach tutors. -->
		<RemindTutors {sending} submit={submit(m.request_reminded_done())} />
	{/if}
	{#if !closed}
		<CloseRequest offers={data.runningOffers} {sending} submit={submit(m.request_closed_done())} />
	{/if}
	<DeleteRequest />
{/snippet}

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={resolve('/(app)/admin/requests')} label={m.nav_requests()} />
		<PageHeader {title} {actions} />
	</div>

	{#if request.state === 'hidden'}
		<section
			aria-labelledby="publish-title"
			class="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-2xl bg-primary p-5 desktop:px-6"
		>
			<div class="flex min-w-0 flex-col gap-1">
				<h2 id="publish-title" class="font-heading text-[21px] font-extrabold">
					{m.request_publish_title()}
				</h2>
				<p>{m.request_publish_text()}</p>
			</div>
			<form method="POST" action="?/publish" use:enhance={submit(m.request_published_done())}>
				<Button type="submit" variant="dark" disabled={sending}>
					<EyeIcon />{m.request_publish()}
				</Button>
			</form>
		</section>
	{/if}

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_340px]">
		<div class="flex min-w-0 flex-col gap-5">
			<Card.Root>
				<Card.Content class="gap-5">
					<div class="flex flex-wrap gap-2">
						<StatusBadge status={request.state} />
						{#if closed && request.placed}<StatusBadge status="placed" />{/if}
					</div>
					<section class="flex flex-col gap-3">
						<h2 class="font-heading text-xl font-bold">
							{closed ? m.request_subjects_heading() : m.request_still_open()}
						</h2>
						<SubjectHoursList subjects={request.subjects} ended={closed} />
					</section>
					<dl class="grid gap-x-6 gap-y-4 border-t pt-5 desktop:grid-cols-2">
						<div class="flex min-w-0 flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.requests_student()}</dt>
							<dd class="font-bold break-words">
								{#if request.student.id}
									<a
										class="underline"
										href={resolve('/(app)/admin/students/[id]', { id: request.student.id })}
									>
										{request.student.name}
									</a>{:else}{request.student.name}{/if}{#if request.student.year !== null}, {m.year_option(
										{
											year: request.student.year
										}
									)}{/if}
							</dd>
						</div>
						<div class="flex min-w-0 flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.requests_owner()}</dt>
							<dd class="font-bold break-words">
								{#if request.owner}
									<a
										class="underline"
										href={resolve('/(app)/admin/[list]/[id]', {
											list: request.owner.list,
											id: request.owner.id
										})}
									>
										{request.owner.name}
									</a>
								{:else}
									{m.requests_owner_deleted()}
								{/if}
							</dd>
						</div>
						<div class="flex flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.requests_created()}</dt>
							<dd class="font-bold">{formatDate(request.createdAt)}</dd>
						</div>
						<div class="flex min-w-0 flex-col gap-0.5 desktop:col-span-2">
							<dt class="text-[15px] text-muted-foreground">{m.request_info()}</dt>
							<dd class="break-words whitespace-pre-line">{request.info || '–'}</dd>
						</div>
					</dl>
				</Card.Content>
			</Card.Root>

			<section aria-labelledby="offers-title" class="mt-2 flex flex-col gap-3.5">
				<h2 id="offers-title" class="font-heading text-xl font-bold">{m.nav_offers()}</h2>
				{#if data.offers.length === 0}
					<p class="text-muted-foreground">
						{request.state === 'hidden' ? m.request_offers_hidden() : m.request_offers_none()}
					</p>
				{/if}
				<OfferReview
					groups={data.offers.length ? [{ request: data.reviewRequest, offers: data.offers }] : []}
					all={data.offers}
				/>
			</section>
		</div>

		<div class="flex min-w-0 flex-col gap-5">
			<Card.Root size="sm">
				<Card.Header><Card.Title>{m.account_notes()}</Card.Title></Card.Header>
				<Card.Content>
					<p class="break-words whitespace-pre-line">{request.notes || '–'}</p>
				</Card.Content>
			</Card.Root>
			<Timeline entries={data.timeline} />
		</div>
	</div>
</div>
