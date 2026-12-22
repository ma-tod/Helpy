<script lang="ts">
	import { resolve } from '$app/paths';
	import Alert from '#lib/components/alert.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.verify_title()} · {m.app_name()}</title></svelte:head>

<SimplePage>
	{#if data.state === 'approved'}
		<PageHeader title={m.verify_approved_title()} intro={m.verify_approved_text()} />
		<Button href={resolve('/(auth)/login')} class="self-start">{m.to_login()}</Button>
	{:else if data.state === 'pending'}
		<PageHeader title={m.verify_pending_title()} intro={m.verify_pending_text()} />
		<a href={resolve('/(auth)/login')} class="font-semibold underline underline-offset-2">
			{m.back_to_login()}
		</a>
	{:else}
		<PageHeader title={m.verify_title()} />
		{#if data.state === 'too_many'}
			<Alert tone="error" title={m.too_many_title()}>{m.too_many_text()}</Alert>
		{:else}
			<Alert tone="error" title={m.verify_invalid_title()}>{m.verify_invalid_text()}</Alert>
			<Button href={resolve('/(auth)/verify/resend')} class="self-start">{m.resend_title()}</Button>
		{/if}
	{/if}
</SimplePage>
