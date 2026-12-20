<script lang="ts">
	import ClipboardListIcon from '@lucide/svelte/icons/clipboard-list';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/avatar.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { genderLabels, type Gender } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import { summaryText, type StudentSummary } from '#lib/students/summary.js';

	let {
		student,
		onedit,
		ondelete
	}: {
		student: {
			id: string;
			name: string;
			gender: Gender;
			year: number;
			email?: string | null;
			summary: StudentSummary;
		};
		onedit: () => void;
		ondelete: () => void;
	} = $props();
</script>

<Card.Root size="sm">
	<Card.Content class="gap-[18px]">
		<div class="flex items-center gap-3">
			<Avatar name={student.name} size="lg" />
			<div class="min-w-0">
				<h2 class="font-heading text-xl leading-snug font-bold">{student.name}</h2>
				<span class="text-muted-foreground">{m.year_option({ year: student.year })}</span>
			</div>
		</div>
		<dl class="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-x-6 gap-y-[18px]">
			<div class="min-w-0">
				<dt class="text-[15px] text-muted-foreground">{m.field_gender()}</dt>
				<dd class="mt-0.5 font-semibold">{genderLabels[student.gender]()}</dd>
			</div>
			<div class="min-w-0">
				<dt class="text-[15px] text-muted-foreground">{m.students_email()}</dt>
				<dd class="mt-0.5 font-semibold wrap-anywhere">
					{student.email || m.students_no_email()}
				</dd>
			</div>
		</dl>
		<div class="flex items-start gap-3 rounded-lg bg-muted px-4 py-3.5">
			<ClipboardListIcon class="size-5 shrink-0 text-status-open-foreground" aria-hidden="true" />
			<p class="min-w-0">{summaryText(student.summary)}</p>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<Button
				variant="outline"
				size="sm"
				href="{resolve('/(app)/(parent)/requests/new')}?student={student.id}"
			>
				{m.students_make_request()}
			</Button>
			<Button variant="ghost" size="sm" onclick={onedit}><PencilIcon />{m.edit()}</Button>
			<Button
				variant="destructive-outline"
				size="icon-sm"
				class="ml-auto"
				aria-label={m.students_delete_label({ name: student.name })}
				onclick={ondelete}
			>
				<Trash2Icon />
			</Button>
		</div>
	</Card.Content>
</Card.Root>
