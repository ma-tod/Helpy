<script lang="ts">
	import { resolve } from '$app/paths';
	import LinkForm from '#lib/account/link-form.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>{m.resend_title()} · {m.app_name()}</title></svelte:head>

<SimplePage>
	<PageHeader title={m.resend_title()} intro={m.resend_intro()} />
	<!-- "Send again" on the registration page posts here without JS: then the answer comes as `form`. -->
	<LinkForm
		data={form?.form ?? data.form}
		sentText={(email: string) => m.resend_sent_text({ email })}
	/>
	<a href={resolve('/(auth)/login')} class="font-semibold underline underline-offset-2">
		{m.back_to_login()}
	</a>
</SimplePage>
