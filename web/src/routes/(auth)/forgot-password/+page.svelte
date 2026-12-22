<script lang="ts">
	import { resolve } from '$app/paths';
	import LinkForm from '#lib/account/link-form.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{m.forgot_title()} · {m.app_name()}</title></svelte:head>

<SimplePage>
	<PageHeader title={m.forgot_title()} intro={m.forgot_intro()} />
	<LinkForm data={data.form} sentText={(email: string) => m.forgot_sent_text({ email })} />
	<a href={resolve('/(auth)/login')} class="font-semibold underline underline-offset-2">
		{m.back_to_login()}
	</a>
</SimplePage>
