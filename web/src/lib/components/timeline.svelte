<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import BellIcon from '@lucide/svelte/icons/bell';
	import CheckIcon from '@lucide/svelte/icons/check';
	import CircleStopIcon from '@lucide/svelte/icons/circle-stop';
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EyeOffIcon from '@lucide/svelte/icons/eye-off';
	import HandshakeIcon from '@lucide/svelte/icons/handshake';
	import LockIcon from '@lucide/svelte/icons/lock';
	import ShrinkIcon from '@lucide/svelte/icons/shrink';
	import SendIcon from '@lucide/svelte/icons/send';
	import Undo2Icon from '@lucide/svelte/icons/undo-2';
	import XIcon from '@lucide/svelte/icons/x';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import type { Component } from 'svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import type { TimelineEntry, TimelineIcon } from '#lib/events.js';
	import { formatDateTime } from '#lib/format.js';
	import { m } from '#lib/paraglide/messages.js';

	/** History of an item, newest first; the newest entry is highlighted. */
	let { entries }: { entries: TimelineEntry[] } = $props();

	const icons: Record<TimelineIcon, Component> = {
		created: PlusIcon,
		reminded: BellIcon,
		changed: PencilIcon,
		placed: CheckIcon,
		closed: LockIcon,
		seen: EyeIcon,
		published: EyeIcon,
		hidden: EyeOffIcon,
		partnership: HandshakeIcon,
		ended: CircleStopIcon,
		forwarded: SendIcon,
		declined: XIcon,
		withdrawn: Undo2Icon,
		shrunk: ShrinkIcon
	};
</script>

<Card.Root size="sm">
	<Card.Header><Card.Title>{m.timeline_title()}</Card.Title></Card.Header>
	<Card.Content>
		{#if entries.length === 0}
			<p class="text-muted-foreground">{m.timeline_empty()}</p>
		{:else}
			<ol>
				{#each entries as entry, i (entry.id)}
					{@const Icon = icons[entry.icon]}
					{@const last = i === entries.length - 1}
					<li class="flex gap-3.5">
						<span class="flex shrink-0 flex-col items-center gap-1" aria-hidden="true">
							<span
								class={[
									'inline-flex size-9 items-center justify-center rounded-full',
									i === 0 ? 'bg-primary' : 'bg-muted'
								]}
							>
								<Icon class="size-[18px]" />
							</span>
							{#if !last}<span class="w-0.5 flex-1 bg-border"></span>{/if}
						</span>
						<div class={['flex min-w-0 flex-1 flex-col gap-0.5 pt-1', !last && 'pb-5']}>
							<strong>{entry.title}</strong>
							<span class="text-[15px] text-muted-foreground">
								<time datetime={entry.at}>{formatDateTime(entry.at)}</time>
								{#if entry.byYou}· {m.timeline_you()}{:else if entry.by}· {entry.by}{/if}
							</span>
							{#if entry.note}
								<p
									class="mt-1 rounded-xl bg-muted px-3.5 py-2.5 text-[15px] text-pretty break-words whitespace-pre-line"
								>
									{entry.note}
								</p>
							{/if}
							{#if entry.changes.length}
								<ul
									class="mt-1 flex flex-col gap-1.5 rounded-xl bg-muted px-3.5 py-2.5 text-[15px]"
								>
									{#each entry.changes as change, j (j)}
										<li class="flex flex-wrap items-center gap-x-2 gap-y-1">
											<span class="text-muted-foreground">{change.label}:</span>
											<del class="text-muted-foreground">{change.before}</del>
											<ArrowRightIcon class="size-4 shrink-0" aria-hidden="true" />
											<span class="sr-only">{m.timeline_changed_to()}</span>
											<strong class="line-clamp-3 min-w-0 break-words">{change.after}</strong>
										</li>
									{/each}
								</ul>
							{/if}
						</div>
					</li>
				{/each}
			</ol>
		{/if}
	</Card.Content>
</Card.Root>
