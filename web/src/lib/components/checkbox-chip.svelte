<script lang="ts">
	import CheckInput from '#lib/components/check-input.svelte';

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
	class="inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-lg border-[1.5px] border-control-border bg-card py-1.5 pr-4 pl-3 font-semibold has-checked:border-primary has-checked:bg-primary-soft has-disabled:cursor-not-allowed has-disabled:opacity-60"
>
	<CheckInput {id} {name} {value} {disabled} bind:checked size="sm" />
	<span>{label}</span>
</label>
