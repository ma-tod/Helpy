<script lang="ts">
	/** Native radio button as a card with title and description, e.g. to pick the account type. */
	let {
		id,
		name,
		value,
		title,
		description,
		checked = false
	}: {
		id: string;
		name: string;
		value: string;
		title: string;
		description: string;
		checked?: boolean;
	} = $props();
</script>

<label
	for={id}
	class="flex cursor-pointer items-start gap-3.5 rounded-2xl border-[1.5px] border-control-border bg-card p-[18px] has-checked:border-primary has-checked:bg-primary-soft"
>
	<input
		{id}
		{name}
		{value}
		{checked}
		type="radio"
		class="mt-0.5 size-[26px] shrink-0 cursor-pointer appearance-none rounded-full border-2 border-checkbox-border bg-card checked:border-8 checked:border-foreground"
	/>
	<span class="flex flex-col gap-0.5">
		<span class="font-heading font-bold">{title}</span>
		<span class="text-[15px] text-muted-foreground">{description}</span>
	</span>
</label>
