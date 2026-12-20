<script lang="ts">
	import PlusIcon from '@lucide/svelte/icons/plus';
	import XIcon from '@lucide/svelte/icons/x';
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import CheckInput from '#lib/components/check-input.svelte';
	import Field from '#lib/components/field.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import { LESSON_MINUTES_MAX, LESSON_MINUTES_MIN } from '#lib/settings/schema.js';
	import { EVENT_GROUPS, normalizeDomain, visibilityTick } from '#lib/settings/settings.js';
	import SettingSwitch from './setting-switch.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors, submitting, enhance } = superForm(data.form, {
		resetForm: false,
		taintedMessage: () => confirm(m.settings_unsaved()),
		onUpdated({ form }) {
			if (form.message === 'saved') toast.success(m.settings_saved());
		}
	});

	function addDomain() {
		const domain = normalizeDomain($form.new_domain);
		if (!domain) {
			$errors.new_domain = [$form.new_domain.trim() ? 'domain_invalid' : 'required'];
			return;
		}
		if (!$form.domains.includes(domain)) $form.domains = [...$form.domains, domain];
		$form.new_domain = '';
		$errors.new_domain = undefined;
	}

	const groupTitle = {
		request: m.nav_requests,
		offer: m.nav_offers,
		partnership: m.nav_partnerships,
		draft: m.nav_reports
	};
	const roleTitle = {
		user: m.settings_role_user,
		member: m.settings_role_member,
		teacher: m.settings_role_teacher
	};
	const rowTitle: Record<string, () => string> = {
		'request.created': m.settings_event_request_created,
		'request.updated': m.settings_event_request_updated,
		'request.closed': m.settings_event_request_closed,
		'request.seen': m.settings_event_seen,
		'offer.created': m.settings_event_offer_created,
		'offer.forwarded': m.settings_event_offer_forwarded,
		'offer.decided': m.settings_event_decided,
		'offer.withdrawn': m.settings_event_offer_withdrawn,
		'offer.shrunk': m.settings_event_offer_shrunk,
		'offer.seen': m.settings_event_seen,
		'partnership.created': m.settings_event_partnership_created,
		'partnership.subjects': m.settings_event_partnership_subjects,
		'partnership.ended': m.settings_event_partnership_ended,
		'draft.created': m.settings_event_draft_created,
		'draft.decided': m.settings_event_decided,
		'draft.withdrawn': m.settings_event_draft_withdrawn
	};
</script>

<svelte:head><title>{m.nav_settings()} · {m.app_name()}</title></svelte:head>

<form method="POST" novalidate class="flex flex-col gap-7" use:enhance>
	<PageHeader title={m.nav_settings()} intro={m.settings_intro()} />

	<Card.Root>
		<Card.Header><Card.Title>{m.nav_offers()}</Card.Title></Card.Header>
		<Card.Content>
			<SettingSwitch
				id="allow-member-hours"
				name="allow_member_hours"
				title={m.settings_member_hours()}
				hint={m.settings_member_hours_hint()}
				bind:checked={$form.allow_member_hours}
			/>
			<SettingSwitch
				id="allow-member-price"
				name="allow_member_price"
				title={m.settings_member_price()}
				hint={m.settings_member_price_hint()}
				bind:checked={$form.allow_member_price}
			/>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header><Card.Title>{m.nav_partnerships()}</Card.Title></Card.Header>
		<Card.Content>
			<SettingSwitch
				id="visible-contacts"
				name="visible_contacts"
				title={m.settings_contacts()}
				hint={m.settings_contacts_hint()}
				bind:checked={$form.visible_contacts}
			/>
			<div class="border-t pt-4 sm:max-w-80">
				<Field
					id="lesson-minutes"
					label={m.settings_lesson_minutes()}
					hint={m.settings_lesson_minutes_hint()}
					error={errorText($errors.lesson_minutes)}
				>
					{#snippet children(props)}
						<Input
							{...props}
							type="number"
							name="lesson_minutes"
							min={LESSON_MINUTES_MIN}
							max={LESSON_MINUTES_MAX}
							step="5"
							bind:value={$form.lesson_minutes}
						/>
					{/snippet}
				</Field>
			</div>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header><Card.Title>{m.settings_registration()}</Card.Title></Card.Header>
		<Card.Content>
			<SettingSwitch
				id="allow-outside-accounts"
				name="allow_outside_accounts"
				title={m.settings_outside_accounts()}
				hint={m.settings_outside_accounts_hint()}
				bind:checked={$form.allow_outside_accounts}
			/>
			<SettingSwitch
				id="allow-teacher-accounts"
				name="allow_teacher_accounts"
				title={m.settings_teacher_accounts()}
				hint={m.settings_teacher_accounts_hint()}
				bind:checked={$form.allow_teacher_accounts}
			/>
			<div class="flex flex-col gap-4 border-t pt-4">
				<div>
					<h3 class="font-semibold">{m.settings_domains()}</h3>
					<p class="text-[15px] text-muted-foreground">{m.settings_domains_hint()}</p>
				</div>
				{#if $form.domains.length > 0}
					<ul class="flex flex-wrap gap-2.5">
						{#each $form.domains as domain (domain)}
							<li
								class="inline-flex items-center gap-1 rounded-lg bg-muted py-1 pr-1 pl-3.5 font-semibold"
							>
								<input type="hidden" name="domains" value={domain} />
								{domain}
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label={m.settings_domain_remove({ domain })}
									onclick={() => ($form.domains = $form.domains.filter((d) => d !== domain))}
								>
									<XIcon />
								</Button>
							</li>
						{/each}
					</ul>
				{/if}
				<div class="flex items-start gap-3">
					<div class="flex-1 sm:max-w-80">
						<Field
							id="new-domain"
							label={m.settings_domain_new()}
							error={errorText($errors.new_domain)}
						>
							{#snippet children(props)}
								<Input
									{...props}
									name="new_domain"
									autocomplete="off"
									placeholder="school.example"
									bind:value={$form.new_domain}
									onkeydown={(e: KeyboardEvent) => {
										if (e.key !== 'Enter') return;
										e.preventDefault();
										addDomain();
									}}
								/>
							{/snippet}
						</Field>
					</div>
					<Button variant="outline" class="mt-[29px]" onclick={addDomain}>
						<PlusIcon />{m.settings_domain_add()}
					</Button>
				</div>
			</div>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header><Card.Title>{m.settings_history()}</Card.Title></Card.Header>
		<Card.Content class="flex flex-col gap-5">
			<SettingSwitch
				id="show-event-actors"
				name="show_event_actors"
				title={m.settings_actors()}
				hint={m.settings_actors_hint()}
				bind:checked={$form.show_event_actors}
			/>
			<p class="border-t pt-4">{m.settings_visibility_intro()}</p>
			{#each EVENT_GROUPS as group (group.item)}
				<table class="w-full border-separate border-spacing-0 rounded-xl border text-left">
					<caption class="pb-2 text-left font-heading text-lg font-bold">
						{groupTitle[group.item]()}
					</caption>
					<thead class="text-sm text-muted-foreground">
						<tr>
							<th class="px-4 py-3 font-semibold">{m.settings_event()}</th>
							{#each group.roles as role (role)}
								<th class="w-20 px-2 py-3 font-semibold sm:w-44">{roleTitle[role]()}</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each group.rows as row (row.id)}
							<tr>
								<th scope="row" class="border-t px-4 py-3 font-semibold">{rowTitle[row.id]()}</th>
								{#each group.roles as role (role)}
									{@const value = visibilityTick(row.id, role)}
									<td class="border-t px-2 py-3">
										<CheckInput
											name="visible"
											{value}
											size="sm"
											aria-label={m.settings_visible_label({
												event: rowTitle[row.id](),
												role: roleTitle[role]()
											})}
											bind:checked={
												() => $form.visible.includes(value),
												(on) =>
													($form.visible = on
														? [...$form.visible, value]
														: $form.visible.filter((v) => v !== value))
											}
										/>
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			{/each}
		</Card.Content>
	</Card.Root>

	<div class="flex justify-end">
		<Button type="submit" disabled={$submitting}>
			{$submitting ? m.sending() : m.save()}
		</Button>
	</div>
</form>
