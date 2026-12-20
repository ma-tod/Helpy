<script lang="ts">
	import * as Card from '#lib/components/ui/card/index.js';
	import { m } from '#lib/paraglide/messages.js';

	/** The "What happens next" card beside a form: numbered steps, each with an optional line below. */
	let { steps }: { steps: { title: string; text?: string }[] } = $props();
</script>

<Card.Root size="sm">
	<Card.Header><Card.Title>{m.request_next_title()}</Card.Title></Card.Header>
	<Card.Content>
		<ol class="flex flex-col gap-5">
			{#each steps as step, i (i)}
				<li class="flex gap-3.5">
					<span
						aria-hidden="true"
						class="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-muted font-heading font-extrabold"
					>
						{i + 1}
					</span>
					<span class="flex flex-col gap-0.5 pt-1">
						<strong class="leading-snug">{step.title}</strong>
						{#if step.text}<span class="text-muted-foreground">{step.text}</span>{/if}
					</span>
				</li>
			{/each}
		</ol>
	</Card.Content>
</Card.Root>
