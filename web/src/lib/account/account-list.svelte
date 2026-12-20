<script lang="ts" generics="Row extends AccountRow">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import SearchIcon from '@lucide/svelte/icons/search';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		ACCOUNT_TABS,
		accountList,
		approvalStatus,
		type AccountRow,
		type AccountTab
	} from '#lib/account/account-list.js';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import TabLinks from '#lib/components/tab-links.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { formatDateTime } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * The admin's list of accounts (tutors, or everyone else): tabs per approval status, search, a table on large
	 * screens and cards on small ones. Pass `base`, the page's own address, resolved.
	 */
	let {
		title,
		base,
		newHref,
		rows,
		columns
	}: {
		title: string;
		base: string;
		/** The form to create an account, resolved. */
		newHref: string;
		rows: Row[];
		/** Between the name and "last online". */
		columns: {
			label: string;
			text: (row: Row) => string | number;
			/** Shorter text for the table; the full one is its tooltip. */
			short?: (row: Row) => string;
		}[];
	} = $props();

	const tabLabel: Record<AccountTab, (inputs: { count: number }) => string> = {
		all: m.accounts_tab_all,
		pending: m.accounts_tab_pending,
		approved: m.accounts_tab_approved,
		rejected: m.accounts_tab_rejected
	};

	let search = $state(page.url.searchParams.get('q') ?? '');
	const tab = $derived(
		ACCOUNT_TABS.find((t) => t === page.url.searchParams.get('status')) ?? 'all'
	);
	const list = $derived(accountList(rows, search, tab));

	/** The view's address: tab and search. */
	function viewHref(tab: AccountTab) {
		const params = [
			['status', tab === 'all' ? '' : tab],
			['q', search.trim()]
		].filter(([, value]) => value);
		return params.length ? `${base}?${new URLSearchParams(params)}` : base;
	}

	// Typing filters right away; the address follows after a short pause, without loading anything.
	let timer: ReturnType<typeof setTimeout> | undefined;
	function typed() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- `base` is resolved above
			void goto(viewHref(tab), { shallow: true, replace: true });
		}, 300);
	}
	// Links and the back button may lead to another search.
	afterNavigate(({ type }) => {
		if (type !== 'link' && type !== 'popstate') return;
		search = new URLSearchParams(location.search).get('q') ?? '';
	});
	$effect(() => () => clearTimeout(timer));

	const tabs = $derived(
		ACCOUNT_TABS.map((t) => ({
			href: viewHref(t),
			label: tabLabel[t]({ count: list.counts[t] }),
			active: tab === t,
			status: t === 'all' ? undefined : approvalStatus[t]
		}))
	);
</script>

<svelte:head><title>{title} · {m.app_name()}</title></svelte:head>

{#snippet person(account: AccountRow)}
	<!-- The name keeps room for the icon, which takes none itself: so it never wraps away from the name. -->
	<span class="block break-words">
		<strong class="pr-9">{account.name}</strong><span class="mr-1 -ml-7 inline-flex align-middle">
			<StatusBadge status={approvalStatus[account.approval]} iconOnly />
		</span>
		{#if account.year !== null}
			<span class="block text-muted-foreground">
				{m.year_option({ year: account.year })}
			</span>
		{/if}
	</span>
	<span class="break-all text-muted-foreground">{account.email}</span>
{/snippet}

{#snippet open(account: AccountRow)}
	{@const waiting = account.approval === 'pending'}
	{@const label = waiting ? m.account_check() : m.account_open()}
	<Button
		variant={waiting ? 'default' : 'outline'}
		size="sm"
		href="{base}/{account.id}"
		aria-label="{label}: {account.name}"
	>
		{label}
	</Button>
{/snippet}

{#snippet actions()}
	<Button href={newHref}><PlusIcon />{m.account_new()}</Button>
{/snippet}

<div class="flex flex-col gap-6 desktop:gap-7">
	<PageHeader {title} {actions} />

	<div class="flex flex-wrap items-center justify-between gap-4">
		<TabLinks label={m.accounts_tabs()} {tabs} />
		<!-- A plain GET form, so Enter searches without JavaScript. -->
		<form
			action={base}
			role="search"
			class="relative w-full desktop:w-auto desktop:max-w-[380px] desktop:min-w-[240px] desktop:flex-1"
		>
			{#if tab !== 'all'}<input type="hidden" name="status" value={tab} />{/if}
			<SearchIcon
				class="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2"
				aria-hidden="true"
			/>
			<Input
				type="search"
				name="q"
				bind:value={search}
				oninput={typed}
				aria-label={m.accounts_search()}
				placeholder={m.accounts_search()}
				class="pl-11"
			/>
		</form>
	</div>
	<p class="sr-only" aria-live="polite">{tabLabel[tab]({ count: list.counts[tab] })}</p>

	{#if list.accounts.length === 0}
		<p class="text-muted-foreground">{m.accounts_none_here()}</p>
	{:else}
		<div class="rounded-2xl border bg-card max-xl:hidden">
			<table class="w-full text-left">
				<thead class="text-[15px] text-muted-foreground">
					<tr>
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.field_name()}</th>
						{#each columns as column (column.label)}
							<th scope="col" class="px-4 py-3.5 font-semibold">{column.label}</th>
						{/each}
						<th scope="col" class="px-4 py-3.5 font-semibold">{m.profile_last_online()}</th>
						<th scope="col"><span class="sr-only">{m.account_open()}</span></th>
					</tr>
				</thead>
				<tbody>
					{#each list.accounts as account (account.id)}
						<tr class="border-t">
							<th scope="row" class="px-4 py-3 font-normal">{@render person(account)}</th>
							{#each columns as column (column.label)}
								{@const text = column.text(account)}
								{@const short = column.short?.(account) ?? text}
								<td class="px-4 py-3">
									{#if short === text}
										{text}
									{:else}
										<span aria-hidden="true" title={String(text)}>{short}</span>
										<span class="sr-only">{text}</span>
									{/if}
								</td>
							{/each}
							<td class="px-4 py-3 whitespace-nowrap">
								{account.lastOnline ? formatDateTime(account.lastOnline) : '–'}
							</td>
							<td class="py-3 pr-4 text-right">{@render open(account)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<ul class="flex flex-col gap-3 xl:hidden">
			{#each list.accounts as account (account.id)}
				<li class="rounded-2xl border bg-card p-4">
					{@render person(account)}
					<dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
						{#each columns as column (column.label)}
							<dt class="text-muted-foreground">{column.label}</dt>
							<dd>{column.text(account)}</dd>
						{/each}
						{#if account.lastOnline}
							<dt class="text-muted-foreground">{m.profile_last_online()}</dt>
							<dd>{formatDateTime(account.lastOnline)}</dd>
						{/if}
					</dl>
					<div class="mt-4">{@render open(account)}</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>
