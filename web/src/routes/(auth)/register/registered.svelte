<script lang="ts">
	import CheckIcon from '@lucide/svelte/icons/check';
	import { resolve } from '$app/paths';
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import type { RegisterRole } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';

	/** Shown after registering: first the address is confirmed, then the school may still have to approve. */
	let { email, role }: { email: string; role: RegisterRole } = $props();

	const next = {
		member: m.registered_step_ready_member,
		user: m.registered_step_ready_user,
		teacher: m.registered_step_ready_teacher
	};
</script>

{#snippet number(n: number, current = false)}
	<span
		class={[
			'grid size-[34px] shrink-0 place-items-center rounded-[10px] font-heading font-bold',
			current ? 'bg-primary' : 'bg-secondary'
		]}
		aria-hidden="true"
	>
		{n}
	</span>
{/snippet}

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
					<span class="block font-bold">{m.registered_step_created()}</span>
				</li>
				<li class="flex gap-4" aria-current="step">
					{@render number(2, true)}
					<span class="flex flex-col gap-3">
						<span>
							<span class="block font-bold">{m.registered_step_confirm()}</span>
							<span class="break-words text-muted-foreground">
								{m.registered_step_confirm_text({ email })}
							</span>
						</span>
						<!-- The resend page answers; it says the same whether the address has an account or not. -->
						<form method="POST" action={resolve('/(auth)/verify/resend')}>
							<input type="hidden" name="email" value={email} />
							<Button type="submit" variant="outline" size="sm">{m.registered_resend()}</Button>
						</form>
					</span>
				</li>
				<li class="flex gap-4">
					{@render number(3)}
					<span>
						<span class="block font-bold">{m.registered_step_review()}</span>
						<span class="text-muted-foreground">{m.registered_step_review_text()}</span>
					</span>
				</li>
				<li class="flex gap-4">
					{@render number(4)}
					<span>
						<span class="block font-bold">{m.registered_step_ready()}</span>
						<span class="text-muted-foreground">{next[role]()}</span>
					</span>
				</li>
			</ol>
		</Card.Content>
	</Card.Root>
</SimplePage>
