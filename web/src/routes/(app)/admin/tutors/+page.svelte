<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountList from '#lib/account/account-list.svelte';
	import { shortList } from '#lib/account/account-list.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	type Row = PageProps['data']['tutors'][number];

	let { data }: PageProps = $props();
</script>

<AccountList
	title={m.nav_tutors()}
	base={resolve('/(app)/admin/tutors')}
	newHref="{resolve('/(app)/admin/accounts/new')}?role=member"
	rows={data.tutors}
	columns={[
		{
			label: m.nav_subjects(),
			text: (a: Row) => a.subjects.join(', ') || '–',
			short: (a: Row) => shortList(a.subjects) || '–'
		},
		{ label: m.overview_active_partnerships(), text: (a: Row) => a.partnerships },
		{ label: m.overview_running_offers(), text: (a: Row) => a.offers }
	]}
/>
