<script lang="ts">
	import { untrack } from 'svelte';
	import type { HTMLSelectAttributes } from 'svelte/elements';
	import { page } from '$app/state';
	import NativeSelect from '#lib/components/native-select.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { EXTERNAL, yearChoices, type YearRange } from '#lib/years.js';

	/**
	 * School year select with the years the school allows (`yearRange` in the page data: the app layout and the
	 * registration load it). `external` adds "External" for tutors.
	 */
	let {
		value = $bindable(),
		external = false,
		...restProps
	}: Omit<HTMLSelectAttributes, 'value'> & { value?: string; external?: boolean } = $props();

	const range = $derived(page.data.yearRange as YearRange);
	// The year the item had when the form opened stays pickable, even outside the range.
	const initial = untrack(() => Number(value) || null);
	const years = $derived(yearChoices(range, initial));
</script>

<NativeSelect bind:value {...restProps}>
	<option value="" disabled>{m.select_placeholder()}</option>
	{#each years as year (year)}
		<option value={String(year)}>{m.year_option({ year })}</option>
	{/each}
	{#if external}
		<option value={String(EXTERNAL)}>{m.year_external()}</option>
	{/if}
</NativeSelect>
