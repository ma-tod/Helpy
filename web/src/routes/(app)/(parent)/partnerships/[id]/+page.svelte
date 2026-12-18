<script lang="ts">
	import CircleStopIcon from '@lucide/svelte/icons/circle-stop';
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { resolve } from '$app/paths';
	import Alert from '#lib/components/alert.svelte';
	import BackLink from '#lib/components/back-link.svelte';
	import Field from '#lib/components/field.svelte';
	import HoursBlocks from '#lib/components/hours-blocks.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import StatusBadge from '#lib/components/status-badge.svelte';
	import Timeline from '#lib/components/timeline.svelte';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { firstName, formatDate, formatHours, formatPrice } from '#lib/format.js';
	import { INFO_MAX, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const p = $derived(data.partnership);
	const title = $derived(
		m.partnership_title({ student: firstName(p.student), member: firstName(p.member.name) })
	);
	const origins = { offer: m.origin_offer, direct: m.origin_direct, draft: m.origin_draft };

	let ending = $state(false);
	// svelte-ignore state_referenced_locally
	const { form, errors, message, submitting, enhance } = superForm(data.form, {
		onResult({ result }) {
			if (result.type === 'redirect') {
				ending = false;
				toast.success(m.partnership_ended());
			}
		}
	});
</script>

<svelte:head><title>{title} · {m.app_name()}</title></svelte:head>

{#snippet actions()}
	{#if p.active}
		<Button variant="destructive-outline" onclick={() => (ending = true)}>
			<CircleStopIcon />{m.partnership_end()}
		</Button>
	{/if}
{/snippet}

<div class="flex flex-col gap-7">
	<div class="flex flex-col gap-3">
		<BackLink href={resolve('/(app)/(parent)/partnerships')} label={m.nav_partnerships()} />
		<PageHeader {title} {actions} />
	</div>

	<div class="grid items-start gap-5 desktop:grid-cols-[minmax(0,1fr)_340px]">
		<div class="flex min-w-0 flex-col gap-5">
			<Card.Root>
				<Card.Content class="gap-5">
					<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
						<StatusBadge status={p.active ? 'active' : 'ended'} />
						<span class="text-muted-foreground">
							{p.active
								? m.partnership_since({ date: formatDate(p.createdAt) })
								: m.partnership_ended_on({ date: formatDate(p.endedAt ?? p.createdAt) })}
						</span>
					</div>
					<ul class="flex flex-col gap-2.5">
						{#each p.subjects as subject (subject.label)}
							<li class="flex flex-wrap items-center gap-3">
								<HoursBlocks hours={subject.hours} ended={!p.active} />
								<span>
									<strong class="font-heading font-bold">{subject.label}</strong>
									<span class="text-muted-foreground">
										{m.hours_per_week({ hours: formatHours(subject.hours) })}
									</span>
								</span>
							</li>
						{/each}
					</ul>
					<dl
						class="grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-4 border-t pt-5"
					>
						{#if p.price !== null}
							<div class="flex flex-col gap-0.5">
								<dt class="text-[15px] text-muted-foreground">{m.partnership_price()}</dt>
								<dd class="font-bold">{m.price_per_hour({ price: formatPrice(p.price) })}</dd>
							</div>
						{/if}
						<div class="flex flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.partnership_origin()}</dt>
							<dd class="font-bold">
								{#if p.requestId}
									<a
										href={resolve('/(app)/(parent)/requests/[id]', { id: p.requestId })}
										class="text-info underline underline-offset-4"
									>
										{origins[p.origin]()}
									</a>
								{:else}
									{origins[p.origin]()}
								{/if}
							</dd>
						</div>
						<div class="flex flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.partnership_start()}</dt>
							<dd class="font-bold">{formatDate(p.createdAt)}</dd>
						</div>
						{#if p.endedAt}
							<div class="flex flex-col gap-0.5">
								<dt class="text-[15px] text-muted-foreground">{m.partnership_end_date()}</dt>
								<dd class="font-bold">{formatDate(p.endedAt)}</dd>
							</div>
						{/if}
					</dl>
					{#if p.endReason}
						<div class="flex flex-col gap-1 rounded-xl bg-muted px-4 py-3">
							<span class="text-[15px] text-muted-foreground">
								{m.partnership_end_reason_shown()}
							</span>
							<p class="text-pretty whitespace-pre-line">{p.endReason}</p>
						</div>
					{/if}
				</Card.Content>
			</Card.Root>

			<Card.Root>
				<Card.Header><Card.Title>{m.partnership_contact()}</Card.Title></Card.Header>
				<Card.Content class="gap-5">
					<dl class="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-4">
						<div class="flex flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">{m.partnership_tutor()}</dt>
							<dd class="font-bold">{p.member.name}</dd>
						</div>
						<div class="flex min-w-0 flex-col gap-0.5">
							<dt class="text-[15px] text-muted-foreground">
								{m.partnership_email({ name: firstName(p.member.name) })}
							</dt>
							<dd class="font-bold break-all">
								<a href="mailto:{p.member.email}" class="text-info underline underline-offset-4">
									{p.member.email}
								</a>
							</dd>
						</div>
					</dl>
					{#if p.active}
						<p class="text-muted-foreground">{m.partnership_contact_hint()}</p>
					{/if}
				</Card.Content>
			</Card.Root>
		</div>

		<Timeline entries={data.timeline} />
	</div>
</div>

<AlertDialog.Root bind:open={ending}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{m.partnership_end_title()}</AlertDialog.Title>
			<AlertDialog.Description>
				{m.partnership_end_text({ member: firstName(p.member.name) })}
			</AlertDialog.Description>
		</AlertDialog.Header>
		<form method="POST" action="?/end" novalidate class="flex flex-col gap-5" use:enhance>
			{#if $message === 'changed'}
				<Alert tone="error" title={m.form_changed()} />
			{/if}
			<Field
				id="end-reason"
				label={m.partnership_end_reason()}
				hint={m.partnership_end_reason_hint({ count: $form.end_reason.length, max: INFO_MAX })}
				error={errorText($errors.end_reason)}
			>
				{#snippet children(props)}
					<Textarea
						{...props}
						name="end_reason"
						maxlength={INFO_MAX}
						bind:value={$form.end_reason}
					/>
				{/snippet}
			</Field>
			<AlertDialog.Footer>
				<AlertDialog.Cancel>{m.back()}</AlertDialog.Cancel>
				<Button type="submit" variant="destructive" disabled={$submitting}>
					<CircleStopIcon />{m.partnership_end()}
				</Button>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
