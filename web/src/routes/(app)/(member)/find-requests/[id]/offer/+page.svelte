<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import Alert from '#lib/components/alert.svelte';
	import BackLink from '#lib/components/back-link.svelte';
	import HoursBlocks from '#lib/components/hours-blocks.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatHours } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import OfferFields from '../../../offer-fields.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const superform = superForm(data.form, {
		dataType: 'form',
		onResult({ result }) {
			if (result.type === 'redirect') toast.success(m.offer_form_sent());
		}
	});
	const { message, submitting, enhance } = superform;

	const steps = [m.offer_next_1, m.offer_next_2, m.offer_next_3];
</script>

<svelte:head><title>{m.offer_form_title()} · {m.app_name()}</title></svelte:head>

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={resolve('/(app)/(member)/find-requests')} label={m.find_title()} />
		<PageHeader title={m.offer_form_title()} />
	</div>

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_290px]">
		<form method="POST" novalidate class="flex flex-col gap-5" use:enhance>
			{#if $message === 'changed'}
				<Alert tone="error" title={m.form_changed()} />
			{/if}

			<OfferFields
				{superform}
				rows={data.rows}
				allowHours={data.allowHours}
				allowPrice={data.allowPrice}
			/>

			<div class="flex flex-wrap items-center gap-3 max-desktop:*:w-full">
				<Button type="submit" disabled={$submitting}>
					{$submitting ? m.sending() : m.offer_form_submit()}
				</Button>
				<Button variant="ghost" href={resolve('/(app)/(member)/find-requests')}>
					{m.cancel()}
				</Button>
			</div>
		</form>

		<div class="flex flex-col gap-5">
			<Card.Root size="sm">
				<Card.Header><Card.Title>{m.offer_the_request()}</Card.Title></Card.Header>
				<Card.Content class="gap-4">
					<ul class="flex flex-col gap-2.5">
						{#each data.request.subjects as subject (subject.id)}
							<li class="flex flex-wrap items-center gap-3">
								<HoursBlocks hours={subject.hours} />
								<span>
									<strong class="font-heading font-bold">{subject.label}</strong>
									<span class="text-muted-foreground">
										{m.find_hours_open({ hours: formatHours(subject.hours) })}
									</span>
								</span>
							</li>
						{/each}
					</ul>
					{#if data.request.info}
						<p class="text-pretty">{data.request.info}</p>
					{/if}
				</Card.Content>
			</Card.Root>

			<Card.Root size="sm">
				<Card.Header><Card.Title>{m.request_next_title()}</Card.Title></Card.Header>
				<Card.Content>
					<ol class="flex flex-col gap-5">
						{#each steps as title, i (i)}
							<li class="flex gap-3.5">
								<span
									aria-hidden="true"
									class="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-muted font-heading font-extrabold"
								>
									{i + 1}
								</span>
								<strong class="pt-1 leading-snug">{title()}</strong>
							</li>
						{/each}
					</ol>
				</Card.Content>
			</Card.Root>
		</div>
	</div>
</div>
