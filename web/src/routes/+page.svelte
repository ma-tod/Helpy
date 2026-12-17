<!-- Placeholder until login exists: checks translations and API access. -->
<script lang="ts">
	import LanguageSwitch from '#lib/components/language-switch.svelte';
	import Logo from '#lib/components/logo.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<main class="mx-auto flex max-w-3xl flex-col gap-7 px-4 py-10">
	<div class="flex items-center justify-between">
		<Logo />
		<LanguageSwitch />
	</div>

	<PageHeader title={m.home_title()} intro={m.home_intro()} />

	<Card.Root>
		<Card.Header><Card.Title>{m.home_api()}</Card.Title></Card.Header>
		<Card.Content>
			{#if data.lessonMinutes === null}
				<p class="text-destructive-text">{m.home_api_error()}</p>
			{:else}
				<p>{m.home_api_ok({ minutes: data.lessonMinutes })}</p>
			{/if}
		</Card.Content>
	</Card.Root>
</main>
