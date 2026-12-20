<script lang="ts">
	import { Switch } from '#lib/components/ui/switch/index.js';

	/** One setting: title and what it does on the left, its switch on the right. */
	let {
		id,
		name,
		title,
		hint,
		checked = $bindable(false)
	}: { id: string; name: string; title: string; hint: string; checked?: boolean } = $props();
</script>

<div class="flex items-center justify-between gap-6 py-4 not-first:border-t first:pt-0">
	<label for={id} class="flex flex-col gap-0.5">
		<span class="font-semibold">{title}</span>
		<span class="text-[15px] text-muted-foreground">{hint}</span>
	</label>
	<Switch {id} {name} bind:checked />
</div>
