<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import { resolve } from '$app/paths';
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import type { RegisterRole } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';

	/** Shown after registering when the school still has to approve the account. */
	let { email, role }: { email: string; role: RegisterRole } = $props();

	const next = {
		member: m.registered_step_ready_member,
		user: m.registered_step_ready_user,
		teacher: m.registered_step_ready_teacher
	};
</script>

<SimplePage>
	<PageHeader title={m.registered_title()} intro={m.registered_intro()} />
	<Card.Root>
		<Card.Content>
			<ol class="flex flex-col gap-6">
				<li class="flex gap-4">
					<span
						class="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-foreground text-primary"
					>
						<CheckIcon class="size-5" strokeWidth={3} aria-hidden="true" />
					</span>
					<span>
						<span class="block font-bold">{m.registered_step_created()}</span>
						<span class="text-muted-foreground">{email}</span>
					</span>
				</li>
				<li class="flex gap-4" aria-current="step">
					<span
						class="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-primary font-heading font-bold"
						aria-hidden="true"
					>
						2
					</span>
					<span>
						<span class="block font-bold">{m.registered_step_review()}</span>
						<span class="text-muted-foreground">{m.registered_step_review_text()}</span>
					</span>
				</li>
				<li class="flex gap-4">
					<span
						class="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-secondary font-heading font-bold"
						aria-hidden="true"
					>
						3
					</span>
					<span>
						<span class="block font-bold">{m.registered_step_ready()}</span>
						<span class="text-muted-foreground">{next[role]()}</span>
					</span>
				</li>
			</ol>
		</Card.Content>
	</Card.Root>
	<Button href={resolve('/(auth)/login')} class="self-start">{m.registered_to_login()}</Button>
</SimplePage>
