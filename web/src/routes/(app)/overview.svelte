<script lang="ts">
	import PageHeader from '#lib/components/page-header.svelte';
	import { m } from '#lib/paraglide/messages.js';

	/** Start page after login; filled with the role screens. */
	let { name }: { name: string } = $props();
</script>

<PageHeader title={m.overview_title({ name: name.split(' ')[0] })} intro={m.overview_intro()} />
