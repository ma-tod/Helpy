<script lang="ts">
	import Field from '#lib/components/field.svelte';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { MEMBER_MESSAGE_MAX, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';

	/** The admin's optional text for the tutor (`member_message`), mailed with the new partnership. */
	let {
		value = $bindable(''),
		hint,
		error
	}: { value?: string; hint: string; error?: string[] } = $props();
</script>

<Field id="member_message" label={m.member_message_label()} {hint} error={errorText(error)}>
	{#snippet children(props)}
		<Textarea {...props} name="member_message" maxlength={MEMBER_MESSAGE_MAX} bind:value />
	{/snippet}
</Field>
