<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountList from '#lib/account/account-list.svelte';
	import { roleLabel } from '#lib/navigation.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	type Row = PageProps['data']['accounts'][number];

	let { data }: PageProps = $props();
</script>

<AccountList
	title={m.nav_accounts()}
	base={resolve('/(app)/admin/accounts')}
	newHref={resolve('/(app)/admin/accounts/new')}
	rows={data.accounts}
	columns={[
		{ label: m.accounts_role(), text: (a: Row) => roleLabel[a.role]() },
		{ label: m.nav_students(), text: (a: Row) => a.students },
		{ label: m.overview_open_requests(), text: (a: Row) => a.openRequests }
	]}
/>
