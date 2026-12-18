<script lang="ts">
	import AppShell from '#lib/components/app-shell/app-shell.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<AppShell role={data.account.privileges} name={data.account.name} counts={data.counts}>
	{@render children()}
</AppShell>
