<script lang="ts" generics="T extends RequestEditData">
	import type { SuperForm } from 'sveltekit-superforms';
	import Field from '#lib/components/field.svelte';
	import SubjectRows from '#lib/components/subject-rows.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { INFO_MAX, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { RequestEditData } from '#lib/requests/schema.js';

	/** The "Which subjects?" and info text cards, shared by asking for tutoring and editing a request. */
	let {
		superform,
		subjects
	}: { superform: SuperForm<T>; subjects: { id: string; label: string }[] } = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors } = superform;

	// The errors of a generic form aren't typed by field; this one is always there.
	const infoErrors = $derived(($errors as { public_info?: string[] }).public_info);
</script>

<SubjectRows {superform} {subjects} />

<Card.Root>
	<Card.Header><Card.Title>{m.request_info_title()}</Card.Title></Card.Header>
	<Card.Content>
		<Field
			id="public-info"
			label={m.request_info()}
			hint={m.request_info_hint({ count: $form.public_info.length, max: INFO_MAX })}
			error={errorText(infoErrors)}
		>
			{#snippet children(props)}
				<Textarea
					{...props}
					name="public_info"
					maxlength={INFO_MAX}
					bind:value={$form.public_info}
				/>
			{/snippet}
		</Field>
	</Card.Content>
</Card.Root>
