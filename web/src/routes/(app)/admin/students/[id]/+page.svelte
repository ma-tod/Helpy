<script lang="ts">
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import { resolve } from '$app/paths';
	import BackLink from '#lib/components/back-link.svelte';
	import OverviewRow from '#lib/components/overview/overview-row.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatDate } from '#lib/format.js';
	import { genderLabels } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import DeleteStudent from './delete-student.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const s = $derived(data.student);
	const facts = $derived([
		{ label: m.field_year(), value: m.year_option({ year: s.year }) },
		{ label: m.field_gender(), value: genderLabels[s.gender]() },
		{ label: m.students_email(), value: s.email ?? m.students_no_email() },
		{ label: m.admin_student_created(), value: formatDate(s.createdAt) }
	]);
</script>

<svelte:head><title>{s.name} · {m.app_name()}</title></svelte:head>

{#snippet actions()}
	<Button variant="outline" href={resolve('/(app)/admin/students/[id]/edit', { id: s.id })}>
		<PencilIcon />{m.edit()}
	</Button>
	<DeleteStudent name={s.name} summary={data.summary} />
{/snippet}

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={resolve('/(app)/admin/students')} label={m.nav_students()} />
		<PageHeader title={s.name} {actions} />
	</div>

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_340px]">
		<div class="flex min-w-0 flex-col gap-5">
			<Card.Root>
				<Card.Header><Card.Title>{m.account_details()}</Card.Title></Card.Header>
				<Card.Content>
					<dl class="grid gap-x-6 gap-y-4 desktop:grid-cols-2">
						{#each facts as fact (fact.label)}
							<div class="flex min-w-0 flex-col gap-0.5">
								<dt class="text-[15px] text-muted-foreground">{fact.label}</dt>
								<dd class="font-bold wrap-anywhere">{fact.value}</dd>
							</div>
						{/each}
						<div class="flex min-w-0 flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.admin_students_owner()}</dt>
							<dd class="font-bold break-words">
								{#if s.owner}
									<a
										class="underline"
										href={resolve('/(app)/admin/[list]/[id]', {
											list: s.owner.list,
											id: s.owner.id
										})}
									>
										{s.owner.name}
									</a>
								{:else}
									{m.requests_owner_deleted()}
								{/if}
							</dd>
							{#if !s.owner || s.owner.isSchool}
								<dd class="text-[15px] text-pretty text-muted-foreground">
									{m.admin_student_no_parent()}
								</dd>
							{/if}
						</div>
					</dl>
				</Card.Content>
			</Card.Root>

			<Card.Root>
				<Card.Header><Card.Title>{m.nav_partnerships()}</Card.Title></Card.Header>
				<Card.Content>
					{#if data.partnerships.length === 0}
						<p class="text-muted-foreground">{m.admin_student_no_partnerships()}</p>
					{:else}
						<ul>
							{#each data.partnerships as partnership (partnership.id)}
								<OverviewRow
									href={resolve('/(app)/admin/partnerships/[id]', { id: partnership.id })}
									title={partnership.tutor}
									text={partnership.subjects}
								>
									{#snippet aside()}
										<StatusBadge status={partnership.running ? 'active' : 'ended'} />
									{/snippet}
								</OverviewRow>
							{/each}
						</ul>
					{/if}
				</Card.Content>
			</Card.Root>

			<Card.Root>
				<Card.Header><Card.Title>{m.nav_requests()}</Card.Title></Card.Header>
				<Card.Content>
					{#if data.requests.length === 0}
						<p class="text-muted-foreground">{m.admin_student_no_requests()}</p>
					{:else}
						<ul>
							{#each data.requests as request (request.id)}
								<OverviewRow
									href={resolve('/(app)/admin/requests/[id]', { id: request.id })}
									title={request.subjects}
									text={m.admin_student_request_from({ date: formatDate(request.createdAt) })}
								>
									{#snippet aside()}<StatusBadge status={request.status} />{/snippet}
								</OverviewRow>
							{/each}
						</ul>
					{/if}
				</Card.Content>
			</Card.Root>
		</div>

		<Card.Root size="sm">
			<Card.Header><Card.Title>{m.account_notes()}</Card.Title></Card.Header>
			<Card.Content>
				<p class="break-words whitespace-pre-line">{s.notes || '–'}</p>
			</Card.Content>
		</Card.Root>
	</div>
</div>
