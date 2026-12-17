<!-- Placeholder to check theme, fonts, translations and API access. Replaced by the real start page. -->
<script lang="ts">
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import CircleDot from '@lucide/svelte/icons/circle-dot';
	import CircleX from '@lucide/svelte/icons/circle-x';
	import Flag from '@lucide/svelte/icons/flag';
	import LanguageSwitch from '#lib/components/language-switch.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const statuses = [
		{
			label: m.status_open(),
			icon: CircleDot,
			class: 'bg-status-open text-status-open-foreground'
		},
		{
			label: m.status_forwarded(),
			icon: ArrowRight,
			class: 'bg-status-forwarded text-status-forwarded-foreground'
		},
		{
			label: m.status_success(),
			icon: CircleCheck,
			class: 'bg-status-success text-status-success-foreground'
		},
		{
			label: m.status_rejected(),
			icon: CircleX,
			class: 'bg-status-rejected text-status-rejected-foreground'
		},
		{ label: m.status_ended(), icon: Flag, class: 'bg-status-ended text-status-ended-foreground' }
	];
</script>

<main class="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10">
	<div class="flex items-center justify-between">
		<span class="font-heading text-xl font-extrabold">{m.app_name()}</span>
		<LanguageSwitch />
	</div>

	<h1 class="font-heading text-3xl leading-tight font-extrabold uppercase">
		<span class="mark">{m.home_title()}</span>
	</h1>
	<p class="text-muted-foreground">{m.home_intro()}</p>

	<Card.Root>
		<Card.Header><Card.Title>{m.home_colors()}</Card.Title></Card.Header>
		<Card.Content class="flex flex-col gap-4">
			<ul class="flex flex-wrap gap-2">
				{#each statuses as status (status.label)}
					<li
						class={['flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold', status.class]}
					>
						<status.icon class="size-4" aria-hidden="true" />
						{status.label}
					</li>
				{/each}
			</ul>
			<div class="flex flex-wrap gap-2">
				<Button>{m.button_primary()}</Button>
				<Button variant="outline">{m.button_secondary()}</Button>
				<Button variant="destructive">{m.button_delete()}</Button>
			</div>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header><Card.Title>{m.home_api()}</Card.Title></Card.Header>
		<Card.Content>
			{#if data.lessonMinutes === null}
				<p class="text-destructive">{m.home_api_error()}</p>
			{:else}
				<p>{m.home_api_ok({ minutes: data.lessonMinutes })}</p>
			{/if}
		</Card.Content>
	</Card.Root>
</main>
