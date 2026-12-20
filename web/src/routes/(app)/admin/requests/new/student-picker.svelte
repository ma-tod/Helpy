<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { superForm, type SuperValidated } from 'sveltekit-superforms';
	import Field from '#lib/components/field.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { StudentData } from '#lib/students/schema.js';
	import StudentFields from '#lib/students/student-fields.svelte';

	interface Student {
		id: string;
		name: string;
		year: number;
		/** Who added the student; null if that account is deleted. */
		owner: string | null;
	}

	/**
	 * Picks a student in a dialog with a search, for a school with hundreds of them. One that isn't there yet can be
	 * added in the same dialog (the page's `student` action), so nothing already filled in on the page gets lost.
	 */
	let {
		students,
		newStudent,
		value = $bindable(),
		error
	}: {
		students: Student[];
		newStudent: SuperValidated<StudentData>;
		value: string;
		error: string | null;
	} = $props();

	let open = $state(false);
	let adding = $state(false);
	let search = $state('');
	let added = $state<Student[]>([]);

	const all = $derived(
		[...added, ...students.filter((s) => !added.some((a) => a.id === s.id))].sort((a, b) =>
			a.name.localeCompare(b.name)
		)
	);
	const picked = $derived(all.find((s) => s.id === value));
	const found = $derived.by(() => {
		const needle = search.trim().toLocaleLowerCase();
		return all.filter((s) =>
			[s.name, s.owner ?? ''].some((text) => text.toLocaleLowerCase().includes(needle))
		);
	});

	// svelte-ignore state_referenced_locally
	const superform = superForm(newStudent, {
		// Loading the page's data again would reset the request's form.
		invalidateAll: false,
		onUpdate({ form, result }) {
			if (!form.valid || result.type !== 'success') return;
			const student = result.data.student as Student;
			added.push(student);
			toast.success(m.students_added({ name: student.name }));
			pick(student);
		}
	});
	const { submitting, enhance, reset } = superform;

	function pick(student: Student) {
		value = student.id;
		open = false;
	}

	async function show(view: 'list' | 'add') {
		// Nobody found: that is most likely the name to add.
		if (view === 'add') reset({ data: { name: found.length === 0 ? search.trim() : '' } });
		adding = view === 'add';
		await tick();
		document.getElementById(adding ? 'student-name' : 'student-search')?.focus();
	}

	const about = (student: Student) =>
		`${m.year_option({ year: student.year })} · ${student.owner ?? m.requests_owner_deleted()}`;
</script>

<input type="hidden" name="student_id" {value} />
<Field id="student" label={m.requests_student()} {error}>
	{#snippet children(props)}
		<button
			{...props}
			type="button"
			aria-haspopup="dialog"
			aria-label="{m.requests_student()}: {picked?.name ?? m.select_placeholder()}"
			class="flex min-h-[50px] w-full cursor-pointer items-center justify-between gap-3 rounded-lg border-[1.5px] border-input bg-card px-3.5 py-2.5 text-left aria-invalid:border-destructive"
			onclick={() => {
				search = '';
				adding = false;
				open = true;
			}}
		>
			{#if picked}
				<span class="min-w-0 break-words">
					<strong class="block">{picked.name}</strong>
					<span class="block text-[15px] text-muted-foreground">{about(picked)}</span>
				</span>
			{:else}
				{m.select_placeholder()}
			{/if}
			<SearchIcon class="size-5 shrink-0" aria-hidden="true" />
		</button>
	{/snippet}
</Field>

<Dialog.Root bind:open>
	<Dialog.Content>
		{#if adding}
			<Dialog.Header>
				<Dialog.Title>{m.students_add()}</Dialog.Title>
				<Dialog.Description>{m.student_picker_add_text()}</Dialog.Description>
			</Dialog.Header>
			<form method="POST" action="?/student" novalidate class="flex flex-col gap-5" use:enhance>
				<StudentFields {superform} />
				<Dialog.Footer>
					<Button variant="outline" onclick={() => show('list')}>{m.back()}</Button>
					<Button type="submit" disabled={$submitting}>
						{$submitting ? m.sending() : m.students_add()}
					</Button>
				</Dialog.Footer>
			</form>
		{:else}
			<Dialog.Header>
				<Dialog.Title>{m.student_picker_title()}</Dialog.Title>
			</Dialog.Header>
			<div class="relative">
				<SearchIcon
					class="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2"
					aria-hidden="true"
				/>
				<Input
					id="student-search"
					type="search"
					bind:value={search}
					aria-label={m.student_picker_search()}
					placeholder={m.student_picker_search()}
					class="pl-11"
				/>
			</div>
			{#if found.length > 0}
				<ul class="relative max-h-[min(420px,45dvh)] overflow-y-auto rounded-xl border">
					{#each found as student (student.id)}
						<li class="not-first:border-t">
							<button
								type="button"
								aria-pressed={student.id === value}
								class="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left -outline-offset-2 hover:bg-muted aria-pressed:bg-primary-soft"
								onclick={() => pick(student)}
							>
								<span class="min-w-0 break-words">
									<strong class="block">{student.name}</strong>
									<span class="block text-[15px] text-muted-foreground">{about(student)}</span>
								</span>
								{#if student.id === value}
									<CheckIcon class="size-5 shrink-0" aria-hidden="true" />
								{/if}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<p class={found.length > 0 ? 'sr-only' : 'text-muted-foreground'} aria-live="polite">
				{found.length > 0
					? m.student_picker_found({ count: found.length })
					: m.student_picker_none()}
			</p>
			<Dialog.Footer>
				<Button variant="outline" class="desktop:mr-auto" onclick={() => show('add')}>
					<PlusIcon />{m.students_add()}
				</Button>
				<Dialog.Close>
					{#snippet child({ props })}
						<Button variant="ghost" {...props}>{m.cancel()}</Button>
					{/snippet}
				</Dialog.Close>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>
