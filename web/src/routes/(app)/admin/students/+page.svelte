<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ListFilter from '#lib/components/list-filter.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import {
		STUDENT_TABS,
		studentList,
		type StudentRow,
		type StudentTab
	} from '#lib/students/student-list.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const tabLabel: Record<StudentTab, (inputs: { count: number }) => string> = {
		all: m.accounts_tab_all,
		school: m.admin_students_tab_school
	};

	let search = $state(page.url.searchParams.get('q') ?? '');
	const tab = $derived(
		STUDENT_TABS.find((t) => t === page.url.searchParams.get('status')) ?? 'all'
	);
	const list = $derived(studentList(data.students, search, tab));

	const owner = (student: StudentRow) =>
		student.owner ??
		(student.ownerDeleted ? m.requests_owner_deleted() : m.admin_students_owner_school());
</script>

<svelte:head><title>{m.nav_students()} · {m.app_name()}</title></svelte:head>

{#snippet actions()}
	<Button href={resolve('/(app)/admin/students/new')}><PlusIcon />{m.students_add()}</Button>
{/snippet}

{#snippet person(student: StudentRow)}
	<strong class="block break-words">{student.name}</strong>
	<span class="block text-muted-foreground">{m.year_option({ year: student.year })}</span>
	{#if student.email}
		<span class="break-all text-muted-foreground">{student.email}</span>
	{/if}
{/snippet}

{#snippet open(student: StudentRow)}
	<Button
		variant="outline"
		size="sm"
		href={resolve('/(app)/admin/students/[id]', { id: student.id })}
		aria-label="{m.account_open()}: {student.name}"
	>
		{m.account_open()}
	</Button>
{/snippet}

<div class="flex flex-col gap-6 desktop:gap-7">
	<PageHeader title={m.nav_students()} intro={m.admin_students_intro()} {actions} />

	<ListFilter
		base={resolve('/(app)/admin/students')}
		tabs={STUDENT_TABS.map((t) => ({ key: t, label: tabLabel[t]({ count: list.counts[t] }) }))}
		{tab}
		bind:search
		tabsLabel={m.admin_students_tabs()}
		searchLabel={m.student_picker_search()}
	/>

	{#if list.students.length === 0}
		<p class="text-muted-foreground">{m.admin_students_none_here()}</p>
	{:else}
		<div class="rounded-2xl border bg-card max-xl:hidden">
			<table class="w-full text-left">
				<thead class="text-[15px] text-muted-foreground">
					<tr>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.field_name()}</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.admin_students_owner()}</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">
							{m.overview_active_partnerships()}
						</th>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.overview_open_requests()}</th>
						<th scope="col"><span class="sr-only">{m.account_open()}</span></th>
					</tr>
				</thead>
				<tbody>
					{#each list.students as student (student.id)}
						<tr class="border-t">
							<th scope="row" class="px-4 py-3 font-normal">{@render person(student)}</th>
							<td class="px-4 py-3 break-words">{owner(student)}</td>
							<td class="px-4 py-3">{student.activePartnerships}</td>
							<td class="px-4 py-3">{student.openRequests}</td>
							<td class="py-3 pr-4 text-right">{@render open(student)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<ul class="flex flex-col gap-3 xl:hidden">
			{#each list.students as student (student.id)}
				<li class="rounded-2xl border bg-card p-4">
					{@render person(student)}
					<dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
						<dt class="text-muted-foreground">{m.admin_students_owner()}</dt>
						<dd class="min-w-0 break-words">{owner(student)}</dd>
						<dt class="text-muted-foreground">{m.overview_active_partnerships()}</dt>
						<dd>{student.activePartnerships}</dd>
						<dt class="text-muted-foreground">{m.overview_open_requests()}</dt>
						<dd>{student.openRequests}</dd>
					</dl>
					<div class="mt-4">{@render open(student)}</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>
