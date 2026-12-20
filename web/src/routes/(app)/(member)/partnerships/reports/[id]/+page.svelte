<script lang="ts">
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import Undo2Icon from '@lucide/svelte/icons/undo-2';
	import { toast } from 'svelte-sonner';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import BackLink from '#lib/components/back-link.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import Timeline from '#lib/components/timeline.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatDate } from '#lib/format.js';
	import { reportStatus } from '#lib/partnerships/report.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const r = $derived(data.report);
	const title = $derived(m.report_detail_title({ student: r.student.name }));
	let open = $state(false);
	let sending = $state(false);
</script>

<svelte:head><title>{title} · {m.app_name()}</title></svelte:head>

{#snippet actions()}
	{#if r.status === 'pending'}
		<AlertDialog.Root bind:open>
			<AlertDialog.Trigger class={buttonVariants({ variant: 'destructive-outline' })}>
				<Undo2Icon />{m.my_offer_withdraw()}
			</AlertDialog.Trigger>
			<AlertDialog.Content>
				<AlertDialog.Header>
					<AlertDialog.Title>{m.report_withdraw_title()}</AlertDialog.Title>
					<AlertDialog.Description>{m.report_withdraw_text()}</AlertDialog.Description>
				</AlertDialog.Header>
				<form
					method="POST"
					action="?/withdraw"
					use:enhance={() => {
						sending = true;
						return async ({ result, update }) => {
							sending = false;
							open = false;
							if (result.type === 'success') toast.success(m.report_withdrawn());
							else if (result.type === 'failure') toast.error(m.report_change_failed());
							await update();
						};
					}}
				>
					<AlertDialog.Footer>
						<AlertDialog.Cancel>{m.keep()}</AlertDialog.Cancel>
						<Button type="submit" variant="destructive" disabled={sending}>
							{m.my_offer_withdraw()}
						</Button>
					</AlertDialog.Footer>
				</form>
			</AlertDialog.Content>
		</AlertDialog.Root>
		<Button
			variant="outline"
			href={resolve('/(app)/(member)/partnerships/reports/[id]/edit', { id: r.id })}
		>
			<PencilIcon />{m.edit()}
		</Button>
	{:else if r.partnershipId}
		<Button variant="outline" href={resolve('/(app)/partnerships/[id]', { id: r.partnershipId })}>
			{m.request_to_partnership()}
		</Button>
	{/if}
{/snippet}

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href="{resolve('/(app)/partnerships')}?reported" label={m.partnerships_reported()} />
		<PageHeader {title} {actions} />
	</div>

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_340px]">
		<Card.Root>
			<Card.Content class="gap-5">
				<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
					<StatusBadge status={reportStatus(r.status)} />
					<span class="text-muted-foreground">
						{r.status === 'pending'
							? m.report_text_pending()
							: r.status === 'declined'
								? m.report_text_declined()
								: m.report_sent_on({ date: formatDate(r.createdAt) })}
					</span>
				</div>
				<SubjectHoursList subjects={r.subjects} ended={r.status !== 'pending'} />
				<dl
					class="grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] gap-4 border-t pt-5"
				>
					<div class="flex flex-col gap-0.5">
						<dt class="text-[15px] text-muted-foreground">
							{m.partnership_student_label({ year: r.student.year })}
						</dt>
						<dd class="font-bold">{r.student.name}</dd>
					</div>
					<div class="flex min-w-0 flex-col gap-0.5">
						<dt class="text-[15px] text-muted-foreground">{m.field_email()}</dt>
						<dd class="font-bold break-all">{r.student.email ?? m.report_no_email()}</dd>
					</div>
					<div class="flex flex-col gap-0.5">
						<dt class="text-[15px] text-muted-foreground">{m.my_offer_created()}</dt>
						<dd class="font-bold">{formatDate(r.createdAt)}</dd>
					</div>
				</dl>
				<div class="flex flex-col gap-2">
					<h2 class="font-heading text-xl font-bold">{m.report_info()}</h2>
					<p class="text-pretty whitespace-pre-line">{r.info || m.my_offer_no_message()}</p>
				</div>
			</Card.Content>
		</Card.Root>

		<Timeline entries={data.timeline} />
	</div>
</div>
