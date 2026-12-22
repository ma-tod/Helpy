<script lang="ts">
	import { getLocale } from '#lib/paraglide/runtime.js';
	import PrivacyDe from './platform/privacy-de.svelte';
	import PrivacyEn from './platform/privacy-en.svelte';
	import TermsDe from './platform/terms-de.svelte';
	import TermsEn from './platform/terms-en.svelte';

	/** Our fixed part of a legal page, in the page's language. */
	let { page }: { page: 'privacy' | 'terms' } = $props();

	const texts = {
		privacy: { de: PrivacyDe, en: PrivacyEn },
		terms: { de: TermsDe, en: TermsEn }
	};
	const Text = $derived(texts[page][getLocale()]);
</script>

<Text />
