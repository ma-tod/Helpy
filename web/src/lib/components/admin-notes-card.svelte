<script lang="ts">
	import Field from '#lib/components/field.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { ADMIN_NOTES_MAX, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';

	/** The admins' own notes as a form card, posted as `admin_notes`. */
	let { value = $bindable(), errors }: { value: string; errors: string[] | undefined } = $props();
</script>

<Card.Root>
	<Card.Content>
		<Field
			id="admin_notes"
			label={m.account_notes()}
			hint={m.account_notes_hint({ count: value.length, max: ADMIN_NOTES_MAX })}
			error={errorText(errors)}
		>
			{#snippet children(props)}
				<Textarea {...props} name="admin_notes" maxlength={ADMIN_NOTES_MAX} bind:value />
			{/snippet}
		</Field>
	</Card.Content>
</Card.Root>
