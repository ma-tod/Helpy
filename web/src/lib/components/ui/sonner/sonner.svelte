<script lang="ts">
	import { Toaster as Sonner, type ToasterProps as SonnerProps } from 'svelte-sonner';
	import CheckIcon from '@lucide/svelte/icons/check';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import InfoIcon from '@lucide/svelte/icons/info';
	import Loader2Icon from '@lucide/svelte/icons/loader-2';

	let { ...restProps }: SonnerProps = $props();
</script>

<!-- Dark toasts with a yellow check, as in the design. -->
<Sonner
	theme="light"
	position="bottom-center"
	class="toaster group"
	style="--normal-bg: var(--foreground); --normal-text: #ffffff; --normal-border: var(--foreground); --border-radius: 16px; --width: min(544px, calc(100vw - 32px));"
	toastOptions={{ classes: { toast: 'gap-3! px-[18px]! py-4! font-sans! text-base!' } }}
	{...restProps}
>
	{#snippet loadingIcon()}
		<Loader2Icon class="size-5 animate-spin" />
	{/snippet}
	{#snippet successIcon()}
		<CheckIcon class="size-5 text-primary" />
	{/snippet}
	{#snippet errorIcon()}
		<CircleAlertIcon class="size-5 text-status-rejected" />
	{/snippet}
	{#snippet infoIcon()}
		<InfoIcon class="size-5" />
	{/snippet}
	{#snippet warningIcon()}
		<CircleAlertIcon class="size-5 text-primary" />
	{/snippet}
</Sonner>
