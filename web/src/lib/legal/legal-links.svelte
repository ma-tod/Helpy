<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.js';

	/** The footer of every page: legal notice, privacy policy, terms of use. */
	let { class: className }: { class?: string } = $props();
</script>

<nav aria-label={m.legal_nav()} class={cn('text-[15px] text-muted-foreground', className)}>
	<ul class="flex flex-wrap gap-x-4 gap-y-1">
		<li><a href={resolve('/imprint')} class="hover:text-foreground">{m.legal_imprint()}</a></li>
		<li><a href={resolve('/privacy')} class="hover:text-foreground">{m.legal_privacy()}</a></li>
		<li><a href={resolve('/terms')} class="hover:text-foreground">{m.terms_title()}</a></li>
	</ul>
</nav>
