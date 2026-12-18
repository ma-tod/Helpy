<script lang="ts">
	import Overview from '../overview.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Overview name={data.account.name} />
