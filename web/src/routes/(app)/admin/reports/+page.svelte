<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import XIcon from '@lucide/svelte/icons/x';
	import { toast } from 'svelte-sonner';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ListFilter from '#lib/components/list-filter.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { formatDate } from '#lib/format.js';
	import { genderLabels } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		REPORT_TABS,
		reportList,
		type ReportTab,
		type ReviewReport
	} from '#lib/partnerships/report-review.js';
	import { reportStatus } from '#lib/partnerships/report.js';
	import AcceptReport from './accept-report.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const tabLabel: Record<ReportTab, (inputs: { count: number }) => string> = {
		pending: m.offers_tab_pending,
		done: m.reports_tab_done
	};

	let search = $state(page.url.searchParams.get('q') ?? '');
	const tab = $derived(
		REPORT_TABS.find((t) => t === page.url.searchParams.get('status')) ?? 'pending'
	);
	const list = $derived(reportList(data.reports, search, tab));

	/** The report of the dialogs; kept after closing, so they can fade out. */
	let asked = $state.raw<ReviewReport | null>(null);
	let accepting = $state(false);
	let declining = $state(false);
	let sending = $state(false);

	/** When it was sent, and once done when that happened. */
	function dates(report: ReviewReport): string {
		const date = formatDate(report.respondedAt ?? report.createdAt);
		switch (report.status) {
			case 'pending':
				return m.review_sent({ date });
			case 'accepted':
				return m.review_accepted({ date });
			case 'withdrawn':
				return m.report_withdrawn_on({ date });
			default:
				return m.report_declined_on({ date });
		}
	}
</script>

<svelte:head><title>{m.nav_reports()} · {m.app_name()}</title></svelte:head>

{#snippet card(report: ReviewReport)}
	{@const { student, member } = report}
	<article class="flex flex-col gap-4 rounded-2xl border bg-card p-5 desktop:p-6">
		<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
			<div class="min-w-0 break-words">
				<h2 class="font-heading text-xl leading-snug font-bold">{student.name}</h2>
				<p class="text-muted-foreground">
					{m.year_option({ year: student.year })}, {genderLabels[report.gender]()}
					{#if student.email}
						· <span class="break-all">{student.email}</span>
					{/if}
				</p>
			</div>
			<StatusBadge status={reportStatus(report.status)} />
		</div>
		<p class="text-[15px]">
			{m.report_by()}
			<a
				class="font-bold break-words text-foreground hover:underline"
				href={resolve('/(app)/admin/[list]/[id]', { list: 'tutors', id: member.id })}
			>
				{member.name}
			</a>
			<span class="text-muted-foreground">· {dates(report)}</span>
		</p>
		<div class="grid gap-x-6 gap-y-3 desktop:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
			<SubjectHoursList subjects={report.subjects} ended={report.status !== 'pending'} />
			{#if report.info}
				<p class="text-pretty break-words whitespace-pre-line">{report.info}</p>
			{/if}
		</div>
		{#if report.status === 'pending'}
			<div class="flex flex-wrap items-center gap-2">
				<Button
					size="sm"
					aria-label={m.report_accept_label({ name: student.name })}
					onclick={() => {
						asked = report;
						accepting = true;
					}}
				>
					<CheckIcon />{m.accept()}
				</Button>
				<Button
					variant="ghost"
					size="sm"
					aria-label={m.report_decline_label({ name: student.name })}
					onclick={() => {
						asked = report;
						declining = true;
					}}
				>
					<XIcon />{m.decline()}
				</Button>
			</div>
		{:else if report.partnershipId}
			<div>
				<Button
					variant="outline"
					size="sm"
					href={resolve('/(app)/admin/partnerships/[id]', { id: report.partnershipId })}
				>
					{m.request_to_partnership()}
				</Button>
			</div>
		{/if}
	</article>
{/snippet}

<div class="flex flex-col gap-6 desktop:gap-7">
	<PageHeader title={m.nav_reports()} intro={m.admin_reports_intro()} />

	<ListFilter
		base={resolve('/(app)/admin/reports')}
		tabs={REPORT_TABS.map((t) => ({
			key: t,
			label: tabLabel[t]({ count: list.counts[t] }),
			status: t === 'pending' ? 'awaiting_review' : undefined
		}))}
		{tab}
		bind:search
		tabsLabel={m.reports_tabs()}
		searchLabel={m.reports_search()}
	/>

	{#if list.reports.length === 0}
		<p class="text-muted-foreground">{m.reports_none_here()}</p>
	{:else}
		<ul class="flex flex-col gap-3.5">
			{#each list.reports as report (report.id)}
				<li>{@render card(report)}</li>
			{/each}
		</ul>
	{/if}
</div>

<Dialog.Root bind:open={accepting}>
	<Dialog.Content>
		{#if asked}
			<AcceptReport report={asked} students={data.students} bind:open={accepting} />
		{/if}
	</Dialog.Content>
</Dialog.Root>

<AlertDialog.Root bind:open={declining}>
	<AlertDialog.Content>
		{#if asked}
			<AlertDialog.Header>
				<AlertDialog.Title>{m.report_decline_title()}</AlertDialog.Title>
				<AlertDialog.Description>
					{m.report_decline_text({ member: asked.member.name, student: asked.student.name })}
				</AlertDialog.Description>
			</AlertDialog.Header>
			<form
				method="POST"
				action="?/decline"
				use:enhance={() => {
					sending = true;
					return async ({ result, update }) => {
						declining = false;
						if (result.type === 'success') toast.success(m.report_declined());
						else if (result.type === 'failure') {
							toast.error(m.report_review_changed());
							await invalidateAll();
						}
						await update();
						sending = false;
					};
				}}
			>
				<input type="hidden" name="id" value={asked.id} />
				<AlertDialog.Footer>
					<AlertDialog.Cancel>{m.cancel()}</AlertDialog.Cancel>
					<Button type="submit" variant="destructive" disabled={sending}>
						<XIcon />{m.decline()}
					</Button>
				</AlertDialog.Footer>
			</form>
		{/if}
	</AlertDialog.Content>
</AlertDialog.Root>
