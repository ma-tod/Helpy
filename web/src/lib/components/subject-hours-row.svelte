<script lang="ts">
	import MinusIcon from '@lucide/svelte/icons/minus';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import Field from '#lib/components/field.svelte';
	import NativeSelect from '#lib/components/native-select.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { HOURS_MAX, HOURS_MIN } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * One subject with its hours per week (whole hours, minus/plus). Sent as `subject_ids` and `hours`, so a form
	 * with several rows posts two lists of the same length. Without JavaScript the hours stay as they are.
	 */
	let {
		id,
		subjects,
		subjectId = $bindable(''),
		hours = $bindable(HOURS_MIN),
		min = HOURS_MIN,
		max = HOURS_MAX,
		error,
		onremove
	}: {
		id: string;
		subjects: { id: string; label: string }[];
		subjectId?: string;
		hours?: number;
		min?: number;
		max?: number;
		error?: string | null;
		/** Leave out for a row that can't be removed (e.g. the last one). */
		onremove?: () => void;
	} = $props();
</script>

<div class="flex flex-wrap items-end gap-3 rounded-xl bg-background p-4">
	<div class="min-w-0 flex-[1_1_240px]">
		<Field id="{id}-subject" label={m.field_subject()} {error}>
			{#snippet children(props)}
				<NativeSelect {...props} name="subject_ids" bind:value={subjectId}>
					<!-- Not disabled: a disabled option isn't sent, and the row would get lost. -->
					<option value="">{m.select_placeholder()}</option>
					{#each subjects as subject (subject.id)}
						<option value={subject.id}>{subject.label}</option>
					{/each}
				</NativeSelect>
			{/snippet}
		</Field>
	</div>
	<fieldset class="flex flex-col gap-1.5" class:self-start={error}>
		<legend class="mb-1.5 leading-snug font-semibold">{m.field_hours_per_week()}</legend>
		<div class="flex items-center gap-2">
			<Button
				variant="outline"
				size="icon"
				aria-label={m.hours_less()}
				disabled={hours <= min}
				onclick={() => (hours = Math.max(min, hours - 1))}
			>
				<MinusIcon />
			</Button>
			<output
				for="{id}-hours"
				aria-live="polite"
				class="min-w-10 text-center font-heading text-[22px] font-extrabold"
			>
				{hours}
			</output>
			<Button
				variant="outline"
				size="icon"
				aria-label={m.hours_more()}
				disabled={hours >= max}
				onclick={() => (hours = Math.min(max, hours + 1))}
			>
				<PlusIcon />
			</Button>
		</div>
		<input type="hidden" id="{id}-hours" name="hours" value={hours} />
	</fieldset>
	{#if onremove}
		<Button
			variant="ghost"
			class="text-destructive-text hover:text-destructive-text"
			onclick={onremove}
		>
			<Trash2Icon />{m.remove()}
		</Button>
	{/if}
</div>
