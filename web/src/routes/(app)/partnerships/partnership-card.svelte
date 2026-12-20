<script lang="ts">
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/avatar.svelte';
	import SubjectHoursList from '#lib/components/subject-hours-list.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { firstName, formatDate } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PartnershipView } from '#lib/partnerships/partnership-view.js';

	let { partnership: p, asTutor = false }: { partnership: PartnershipView; asTutor?: boolean } =
		$props();
</script>

<Card.Root size="sm" class="relative transition-shadow hover:shadow-md">
	<Card.Content class="gap-4">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div class="flex min-w-0 items-center gap-3.5">
				<Avatar name={asTutor ? p.student.name : p.member.name} />
				<div class="min-w-0">
					<h2 class="font-heading text-xl leading-snug font-bold">
						<!-- The whole card is the link (stretched over it). -->
						<a
							href={resolve('/(app)/partnerships/[id]', { id: p.id })}
							class="text-foreground after:absolute after:inset-0 after:rounded-[inherit] hover:text-foreground focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring"
						>
							{m.partnership_title({
								student: firstName(p.student.name),
								member: firstName(p.member.name)
							})}
						</a>
					</h2>
					<span class="text-muted-foreground">
						{asTutor
							? m.partnership_student_year({ name: p.student.name, year: p.student.year })
							: m.partnership_tutors({ name: p.member.name })}
					</span>
				</div>
			</div>
			<StatusBadge status={p.active ? 'active' : 'ended'} />
		</div>
		<SubjectHoursList subjects={p.subjects} ended={!p.active} />
		<p class="text-muted-foreground">
			{p.active
				? m.partnership_since({ date: formatDate(p.createdAt) })
				: m.partnership_ended_on({ date: formatDate(p.endedAt ?? p.createdAt) })}
		</p>
	</Card.Content>
</Card.Root>
