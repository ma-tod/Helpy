<script lang="ts">
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import LegalText from '#lib/legal/legal-text.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.legal_imprint()} · {m.app_name()}</title></svelte:head>

<SimplePage width="lg">
	<PageHeader title={m.legal_imprint()} />
	<Card.Root>
		<Card.Content>
			{#if data.legal.imprint.trim()}
				<LegalText school={data.legal.imprint} />
			{:else}
				<p class="text-muted-foreground">{m.legal_imprint_missing()}</p>
			{/if}
		</Card.Content>
	</Card.Root>
</SimplePage>
