<script lang="ts">
	import { resolve } from '$app/paths';
	import { superForm } from 'sveltekit-superforms';
	import Alert from '#lib/components/alert.svelte';
	import Field from '#lib/components/field.svelte';
	import LanguageSwitch from '#lib/components/language-switch.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import LegalLinks from '#lib/legal/legal-links.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Read once on purpose; Superforms keeps the form up to date after a submit.
	// svelte-ignore state_referenced_locally
	const { form, errors, message, submitting, enhance } = superForm(data.form);

	// Decoration on the yellow side: a timetable with a few subjects.
	const tiles: ({ label: () => string; dark?: boolean } | null)[] = [
		null,
		null,
		{ label: m.login_tile_english },
		null,
		null,
		{ label: m.login_tile_maths, dark: true },
		null,
		null,
		null,
		{ label: m.login_tile_physics },
		null,
		{ label: m.login_tile_german },
		null,
		{ label: m.login_tile_maths, dark: true },
		null,
		{ label: m.login_tile_art },
		null,
		{ label: m.login_tile_latin },
		null,
		null
	];
</script>

<svelte:head><title>{m.login_title()} · {m.app_name()}</title></svelte:head>

<div class="flex min-h-dvh flex-col desktop:flex-row">
	<div
		class="flex flex-col justify-between gap-10 bg-primary px-5 py-4 desktop:w-[51%] desktop:px-16 desktop:py-14"
	>
		<span class="font-heading text-[32px] leading-none font-black tracking-[0.02em] uppercase">
			{m.app_name()}
		</span>
		<div class="hidden flex-col gap-10 desktop:flex">
			<div aria-hidden="true" class="grid max-w-[560px] grid-cols-5 gap-2">
				{#each tiles as tile, i (i)}
					<span
						class={[
							'flex h-14 items-center justify-center rounded-xl font-heading text-[15px] font-bold',
							!tile && 'bg-white/25',
							tile && !tile.dark && 'bg-card',
							tile?.dark && 'bg-foreground text-primary'
						]}
					>
						{tile?.label()}
					</span>
				{/each}
			</div>
			<div class="flex max-w-[560px] flex-col gap-3">
				<p class="font-heading text-[38px] leading-tight font-extrabold uppercase">
					{m.login_tagline()}
				</p>
				<p class="text-lg">{m.login_intro()}</p>
			</div>
		</div>
	</div>

	<main class="flex flex-1 flex-col px-5 py-6 desktop:px-16">
		<div class="flex justify-end"><LanguageSwitch /></div>
		<div class="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-6 py-8">
			<h1 class="font-heading text-2xl font-extrabold uppercase desktop:text-[40px]">
				<span class="mark">{m.login_title()}</span>
			</h1>

			{#if $message === 'credentials'}
				<Alert tone="error" title={m.login_error_title()}>{m.login_error_text()}</Alert>
			{:else if $errors.email || $errors.password}
				<Alert tone="error" title={m.login_error_missing()} />
			{:else if data.passwordChanged}
				<Alert title={m.login_password_changed()} />
			{/if}

			<form method="POST" class="flex flex-col gap-5" use:enhance>
				<Field id="email" label={m.field_email()}>
					{#snippet children(props)}
						<Input
							{...props}
							name="email"
							type="email"
							autocomplete="email"
							placeholder="name@example.org"
							bind:value={$form.email}
							required
						/>
					{/snippet}
				</Field>
				<Field id="password" label={m.field_password()}>
					{#snippet children(props)}
						<Input
							{...props}
							name="password"
							type="password"
							autocomplete="current-password"
							required
						/>
					{/snippet}
				</Field>
				<a
					href={resolve('/(auth)/forgot-password')}
					class="-mt-3 self-end text-sm font-semibold underline underline-offset-2"
				>
					{m.login_forgot()}
				</a>
				<Button type="submit" class="mt-1 w-full" disabled={$submitting}>
					{$submitting ? m.sending() : m.login_submit()}
				</Button>
			</form>

			<p class="text-muted-foreground">
				{m.login_no_account()}
				<a
					href={resolve('/(auth)/register')}
					class="ml-1 font-semibold underline underline-offset-2"
				>
					{m.login_register()}
				</a>
			</p>
			<p>
				<a
					href={resolve('/(auth)/verify/resend')}
					class="text-muted-foreground underline underline-offset-2"
				>
					{m.login_resend()}
				</a>
			</p>
		</div>
		<LegalLinks />
	</main>
</div>
