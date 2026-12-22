<script lang="ts">
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import TermsText from '#lib/legal/terms-text.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.terms_title()} · {m.app_name()}</title></svelte:head>

<SimplePage width="lg">
	<PageHeader title={m.terms_title()} />
	<Card.Root>
		<Card.Content class="flex flex-col gap-3">
			<TermsText school={data.legal.terms_school} version={data.legal.terms_version} />
		</Card.Content>
	</Card.Root>
</SimplePage>
