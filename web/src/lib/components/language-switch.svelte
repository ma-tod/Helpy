<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale, locales, setLocale } from '#lib/paraglide/runtime.js';

	// setLocale stores the choice in a cookie and reloads the page.
</script>

<div role="group" aria-label={m.language_switch()} class="flex gap-1">
	{#each locales as locale (locale)}
		<Button
			variant={locale === getLocale() ? 'secondary' : 'ghost'}
			size="sm"
			aria-pressed={locale === getLocale()}
			onclick={() => void setLocale(locale)}
		>
			{locale.toUpperCase()}
		</Button>
	{/each}
</div>
