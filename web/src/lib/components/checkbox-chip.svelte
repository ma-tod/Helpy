<script lang="ts">
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';

	/** Checkbox as a selectable chip, e.g. for subjects. */
	let {
		id,
		label,
		checked = $bindable(false),
		name,
		value,
		disabled
	}: {
		id: string;
		label: string;
		checked?: boolean;
		name?: string;
		value?: string;
		disabled?: boolean;
	} = $props();
</script>

<label
	for={id}
	class="inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-lg border-[1.5px] border-control-border bg-card py-1.5 pr-4 pl-3 font-semibold has-disabled:cursor-not-allowed has-disabled:opacity-60 has-data-checked:border-primary has-data-checked:bg-primary-soft"
>
	<Checkbox {id} {name} {value} {disabled} bind:checked class="size-[22px] rounded-[7px]" />
	<span>{label}</span>
</label>
