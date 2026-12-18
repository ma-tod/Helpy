<script lang="ts">
	import { resolve } from '$app/paths';
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import TermsText from '#lib/components/terms-text.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { m } from '#lib/paraglide/messages.js';
</script>

<svelte:head><title>{m.terms_title()} · {m.app_name()}</title></svelte:head>

<SimplePage>
	<PageHeader title={m.terms_title()} />
	<Card.Root>
		<Card.Content><TermsText /></Card.Content>
	</Card.Root>
	<a
		href={resolve('/(auth)/register')}
		class="self-start font-semibold underline underline-offset-2"
	>
		{m.terms_back()}
	</a>
</SimplePage>
