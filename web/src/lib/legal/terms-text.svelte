<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import LegalText from './legal-text.svelte';
	import PlatformText from './platform-text.svelte';

	/** The whole terms of use: ours and the school's, with the version people agree to. */
	let { school, version }: { school: string; version: number } = $props();
</script>

<p class="text-[15px] text-muted-foreground">{m.legal_terms_version({ version })}</p>
<LegalText {school}><PlatformText page="terms" /></LegalText>
