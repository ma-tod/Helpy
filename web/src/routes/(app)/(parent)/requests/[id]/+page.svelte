<script lang="ts">
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import { toast } from 'svelte-sonner';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import BackLink from '#lib/components/back-link.svelte';
	import HoursBlocks from '#lib/components/hours-blocks.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import Timeline from '#lib/components/timeline.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { firstName, formatHours, formatList } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const request = $derived(data.request);
	const studentFirstName = $derived(firstName(request.student.name));
	let deleting = $state(false);
</script>

<svelte:head>
	<title>{m.request_title({ name: studentFirstName })} · {m.app_name()}</title>
</svelte:head>

{#snippet actions()}
	{#if !request.closed}
		<Button
			variant="outline"
			href={resolve('/(app)/(parent)/requests/[id]/edit', { id: request.id })}
		>
			<PencilIcon />{m.edit()}
		</Button>
	{/if}
	<AlertDialog.Root>
		<AlertDialog.Trigger class={buttonVariants({ variant: 'destructive-outline' })}>
			<Trash2Icon />{m.delete()}
		</AlertDialog.Trigger>
		<AlertDialog.Content>
			<AlertDialog.Header>
				<AlertDialog.Title>{m.request_delete_title()}</AlertDialog.Title>
				<AlertDialog.Description>{m.request_delete_text()}</AlertDialog.Description>
			</AlertDialog.Header>
			<form
				method="POST"
				action="?/delete"
				use:enhance={() => {
					deleting = true;
					return async ({ result, update }) => {
						if (result.type === 'redirect') toast.success(m.request_deleted());
						await update();
						deleting = false;
					};
				}}
			>
				<AlertDialog.Footer>
					<AlertDialog.Cancel>{m.keep()}</AlertDialog.Cancel>
					<Button type="submit" variant="destructive" disabled={deleting}>{m.delete()}</Button>
				</AlertDialog.Footer>
			</form>
		</AlertDialog.Content>
	</AlertDialog.Root>
{/snippet}

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={resolve('/(app)/(parent)/requests')} label={m.nav_my_requests()} />
		<PageHeader title={m.request_title({ name: studentFirstName })} {actions} />
	</div>

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_360px]">
		<div class="flex min-w-0 flex-col gap-5">
			<Card.Root>
				<Card.Content class="gap-5">
					<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
						{#if request.closed}
							<StatusBadge status="closed" />
							{#if request.successful}<StatusBadge status="placed" />{/if}
						{:else}
							<StatusBadge status="open" />
						{/if}
						<span class="text-muted-foreground">
							{request.student.name}{#if request.student.year}, {m.year_option({
									year: request.student.year
								})}{/if}
						</span>
					</div>

					<section class="flex flex-col gap-3">
						<h2 class="font-heading text-xl font-bold">
							{request.closed ? m.request_subjects_heading() : m.request_still_open()}
						</h2>
						<ul class="flex flex-col gap-2.5">
							{#each request.subjects as subject (subject.label)}
								<li class="flex flex-wrap items-center gap-3">
									<HoursBlocks hours={subject.hours} ended={request.closed} />
									<span>
										<strong class="font-heading font-bold">{subject.label}</strong>
										<span class="text-muted-foreground">
											{m.hours_per_week({ hours: formatHours(subject.hours) })}
										</span>
									</span>
								</li>
							{/each}
						</ul>
					</section>

					{#if request.public_info}
						<section class="flex flex-col gap-3 border-t pt-5">
							<h2 class="font-heading text-xl font-bold">{m.request_info()}</h2>
							<p class="text-pretty whitespace-pre-line">{request.public_info}</p>
						</section>
					{/if}

					{#if request.closed}
						<p class="text-muted-foreground">{m.request_closed_note()}</p>
					{/if}
				</Card.Content>
			</Card.Root>

			{#if data.offersFrom.length}
				<section
					class="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary p-5 desktop:rounded-3xl desktop:px-6"
				>
					<div class="flex min-w-0 flex-col gap-0.5">
						<h2 class="font-heading text-xl font-bold">
							{m.request_offers_waiting({ count: data.offersFrom.length })}
						</h2>
						<p>{m.request_offers_from({ names: formatList(data.offersFrom) })}</p>
					</div>
					<Button variant="dark" href={resolve('/(app)/(parent)/offers')}>
						{m.request_offers_view()}
					</Button>
				</section>
			{/if}
		</div>

		<Timeline entries={data.timeline} />
	</div>
</div>
