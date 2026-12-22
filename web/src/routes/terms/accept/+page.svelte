<script lang="ts">
	import { superForm } from 'sveltekit-superforms';
	import CheckInput from '#lib/components/check-input.svelte';
	import PageHeader from '#lib/components/page-header.svelte';
	import SimplePage from '#lib/components/simple-page.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { errorText } from '#lib/forms.js';
	import TermsText from '#lib/legal/terms-text.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const { form, errors, enhance } = superForm(data.form);
</script>

<svelte:head><title>{m.terms_accept_title()} · {m.app_name()}</title></svelte:head>

<SimplePage>
	{#if data.updated}
		<PageHeader title={m.terms_updated_title()} intro={m.terms_updated_intro()} />
	{:else}
		<PageHeader title={m.terms_accept_title()} intro={m.terms_accept_intro()} />
	{/if}

	<form method="POST" use:enhance class="flex flex-col gap-7">
		<Card.Root>
			<Card.Content class="flex flex-col gap-5">
				<div
					class="flex max-h-[420px] flex-col gap-3 overflow-y-auto rounded-2xl bg-background p-5"
				>
					<TermsText school={data.legal.terms_school} version={data.legal.terms_version} />
				</div>
				<div class="flex flex-col gap-1.5">
					<label class="flex cursor-pointer items-center gap-3">
						<CheckInput
							name="tos"
							required
							checked={$form.tos}
							aria-invalid={$errors.tos ? true : undefined}
							aria-describedby={$errors.tos ? 'tos-error' : undefined}
						/>
						{m.terms_accept_check()}
					</label>
					{#if $errors.tos}
						<p id="tos-error" class="font-semibold text-destructive-text">
							{errorText($errors.tos)}
						</p>
					{/if}
				</div>
			</Card.Content>
		</Card.Root>
		<div class="flex flex-wrap items-center gap-3">
			<Button type="submit">{m.terms_accept_submit()}</Button>
			<Button type="submit" variant="ghost" formaction="/logout" formnovalidate>
				{m.logout()}
			</Button>
		</div>
	</form>
</SimplePage>
