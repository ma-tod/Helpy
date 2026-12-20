<script lang="ts">
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/avatar.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { formatDate } from '#lib/format.js';
	import { reportStatus, type Report } from '#lib/partnerships/report.js';
	import { m } from '#lib/paraglide/messages.js';

	let { report: r }: { report: Report } = $props();
</script>

<Card.Root size="sm" class="relative transition-shadow hover:shadow-md">
	<Card.Content class="gap-4">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="flex min-w-0 items-center gap-3.5">
				<Avatar name={r.student.name} />
				<div class="min-w-0">
					<h2 class="font-heading text-xl leading-snug font-bold">
						<!-- The whole card is the link (stretched over it). -->
						<a
							href={resolve('/(app)/(member)/partnerships/reports/[id]', { id: r.id })}
							class="text-foreground after:absolute after:inset-0 after:rounded-[inherit] hover:text-foreground focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring"
						>
							{r.student.name}
						</a>
					</h2>
					<span class="text-muted-foreground">{m.year_option({ year: r.student.year })}</span>
				</div>
			</div>
			<StatusBadge status={reportStatus(r.status)} />
		</div>
		<SubjectHoursList subjects={r.subjects} ended={r.status !== 'pending'} />
		<p class="text-muted-foreground">{m.report_sent_on({ date: formatDate(r.createdAt) })}</p>
	</Card.Content>
</Card.Root>
