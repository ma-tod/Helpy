<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';

	/** "← My requests" above the page header of a sub page. Pass `href` already resolved: `resolve(...)`. */
	let { href, label }: { href: string; label: string } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the caller resolves `href` -->
<a
	{href}
	class="inline-flex min-h-11 items-center gap-2 self-start text-info underline underline-offset-4"
>
	<ArrowLeftIcon class="size-[18px]" aria-hidden="true" />
	{label}
</a>
