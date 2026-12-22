<script lang="ts">
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import LegalText from '#lib/legal/legal-text.svelte';
	import PlatformText from '#lib/legal/platform-text.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.legal_privacy()} · {m.app_name()}</title></svelte:head>

<SimplePage width="lg">
	<PageHeader title={m.legal_privacy()} />
	<Card.Root>
		<Card.Content>
			<LegalText school={data.legal.privacy_school}><PlatformText page="privacy" /></LegalText>
		</Card.Content>
	</Card.Root>
</SimplePage>
