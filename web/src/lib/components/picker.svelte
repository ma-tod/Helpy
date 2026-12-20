<script module lang="ts">
	export interface PickerItem {
		id: string;
		name: string;
		/** The line below the name; the search looks there too. */
		about: string;
	}
</script>

<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import SearchIcon from '@lucide/svelte/icons/search';
	import type { Snippet } from 'svelte';
	import Field from '#lib/components/field.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { m } from '#lib/paraglide/messages.js';

	/** Picks one of many in a dialog with a search, posted as `name`. */
	let {
		id,
		name,
		label,
		title,
		searchLabel,
		items,
		value = $bindable(),
		error,
		open = $bindable(false),
		onopen,
		instead,
		action
	}: {
		id: string;
		name: string;
		label: string;
		title: string;
		searchLabel: string;
		items: PickerItem[];
		value: string;
		error: string | null;
		open?: boolean;
		onopen?: () => void;
		/** Shown in the dialog in place of the list. */
		instead?: Snippet;
		/** Another way out at the bottom of the list; gets the search if it finds nobody. */
		action?: Snippet<[notFound: string]>;
	} = $props();

	let search = $state('');

	const sorted = $derived(items.toSorted((a, b) => a.name.localeCompare(b.name)));
	const picked = $derived(items.find((item) => item.id === value));
	const found = $derived.by(() => {
		const needle = search.trim().toLocaleLowerCase();
		return sorted.filter((item) =>
			[item.name, item.about].some((text) => text.toLocaleLowerCase().includes(needle))
		);
	});
</script>

<input type="hidden" {name} {value} />
<Field {id} {label} {error}>
	{#snippet children(props)}
		<button
			{...props}
			type="button"
			aria-haspopup="dialog"
			aria-label="{label}: {picked?.name ?? m.select_placeholder()}"
			class="flex min-h-[50px] w-full cursor-pointer items-center justify-between gap-3 rounded-lg border-[1.5px] border-input bg-card px-3.5 py-2.5 text-left aria-invalid:border-destructive"
			onclick={() => {
				search = '';
				onopen?.();
				open = true;
			}}
		>
			{#if picked}
				<span class="min-w-0 break-words">
					<strong class="block">{picked.name}</strong>
					<span class="block text-[15px] text-muted-foreground">{picked.about}</span>
				</span>
			{:else}
				{m.select_placeholder()}
			{/if}
			<SearchIcon class="size-5 shrink-0" aria-hidden="true" />
		</button>
	{/snippet}
</Field>

<Dialog.Root bind:open>
	<Dialog.Content>
		{#if instead}
			{@render instead()}
		{:else}
			<Dialog.Header>
				<Dialog.Title>{title}</Dialog.Title>
			</Dialog.Header>
			<div class="relative">
				<SearchIcon
					class="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2"
					aria-hidden="true"
				/>
				<Input
					id="{id}-search"
					type="search"
					bind:value={search}
					aria-label={searchLabel}
					placeholder={searchLabel}
					class="pl-11"
				/>
			</div>
			{#if found.length > 0}
				<ul class="relative max-h-[min(420px,45dvh)] overflow-y-auto rounded-xl border">
					{#each found as item (item.id)}
						<li class="not-first:border-t">
							<button
								type="button"
								aria-pressed={item.id === value}
								class="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left -outline-offset-2 hover:bg-muted aria-pressed:bg-primary-soft"
								onclick={() => {
									value = item.id;
									open = false;
								}}
							>
								<span class="min-w-0 break-words">
									<strong class="block">{item.name}</strong>
									<span class="block text-[15px] text-muted-foreground">{item.about}</span>
								</span>
								{#if item.id === value}
									<CheckIcon class="size-5 shrink-0" aria-hidden="true" />
								{/if}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<p class={found.length > 0 ? 'sr-only' : 'text-muted-foreground'} aria-live="polite">
				{found.length > 0 ? m.picker_found({ count: found.length }) : m.picker_none()}
			</p>
			<Dialog.Footer>
				{@render action?.(found.length === 0 ? search.trim() : '')}
				<Dialog.Close>
					{#snippet child({ props })}
						<Button variant="ghost" {...props}>{m.cancel()}</Button>
					{/snippet}
				</Dialog.Close>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>
