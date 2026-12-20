<script lang="ts">
	import MinusIcon from '@lucide/svelte/icons/minus';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import type { SuperForm } from 'sveltekit-superforms';
	import CheckInput from '#lib/components/check-input.svelte';
	import Field from '#lib/components/field.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { formatHours } from '#lib/format.js';
	import { HOURS_MIN, INFO_MAX, errorText } from '#lib/forms.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { OfferData } from '#lib/offers/schema.js';
	import type { OfferRow } from '#lib/offers/offer-form.js';

	let {
		superform,
		rows,
		allowHours,
		allowPrice
	}: {
		superform: SuperForm<OfferData>;
		rows: OfferRow[];
		allowHours: boolean;
		allowPrice: boolean;
	} = $props();

	// svelte-ignore state_referenced_locally
	const { form, errors } = superform;

	function toggle(id: string, on: boolean) {
		$form.subject_ids = on ? [...$form.subject_ids, id] : $form.subject_ids.filter((s) => s !== id);
	}

	function step(index: number, by: number, max: number) {
		const hours = [...$form.hours];
		hours[index] = Math.min(max, Math.max(HOURS_MIN, hours[index] + by));
		$form.hours = hours;
	}
</script>

<Card.Root>
	<Card.Header><Card.Title id="offer-subjects">{m.offer_form_what()}</Card.Title></Card.Header>
	<Card.Content class="flex flex-col gap-3">
		<fieldset class="flex flex-col gap-3" aria-labelledby="offer-subjects">
			{#each rows as row, i (row.id)}
				{@const ticked = $form.subject_ids.includes(row.id)}
				<div
					class={[
						'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border p-4',
						ticked ? 'border-primary bg-primary-soft' : 'border-control-border bg-card'
					]}
				>
					<input type="hidden" name="row_ids" value={row.id} />
					<input type="hidden" name="hours" value={$form.hours[i]} />
					<label class="flex min-w-0 flex-[1_1_220px] cursor-pointer items-center gap-4">
						<CheckInput
							name="subject_ids"
							value={row.id}
							checked={ticked}
							onchange={(e: Event) => toggle(row.id, (e.currentTarget as HTMLInputElement).checked)}
						/>
						<span class="flex flex-col">
							<strong class="font-heading font-bold">{row.label}</strong>
							<span class="text-muted-foreground">
								{m.offer_form_open({ hours: formatHours(row.max) })}
							</span>
						</span>
					</label>
					{#if ticked && allowHours && row.max > HOURS_MIN}
						<div
							class="flex items-center gap-3 max-desktop:pl-[42px]"
							role="group"
							aria-label={m.offer_form_hours({ subject: row.label })}
						>
							<Button
								variant="outline"
								size="icon"
								disabled={$form.hours[i] <= HOURS_MIN}
								aria-label={m.offer_form_less()}
								onclick={() => step(i, -1, row.max)}
							>
								<MinusIcon />
							</Button>
							<output
								class="min-w-14 text-center font-heading text-lg font-extrabold"
								aria-live="polite"
							>
								{m.hours_short({ hours: formatHours($form.hours[i]) })}
							</output>
							<Button
								variant="outline"
								size="icon"
								disabled={$form.hours[i] >= row.max}
								aria-label={m.offer_form_more()}
								onclick={() => step(i, 1, row.max)}
							>
								<PlusIcon />
							</Button>
						</div>
					{/if}
				</div>
			{/each}
		</fieldset>
		{#if $errors.subject_ids?._errors}
			<p class="font-semibold text-destructive-text">{errorText($errors.subject_ids._errors)}</p>
		{/if}
	</Card.Content>
</Card.Root>

<Card.Root>
	<Card.Header>
		<Card.Title>
			{allowPrice ? m.offer_form_price_message() : m.offer_form_message_title()}
		</Card.Title>
	</Card.Header>
	<Card.Content class="flex flex-col gap-5">
		{#if allowPrice}
			<div class="desktop:max-w-[260px]">
				<Field id="price" label={m.field_price()} error={errorText($errors.price)}>
					{#snippet children(props)}
						<Input {...props} name="price" inputmode="decimal" bind:value={$form.price} />
					{/snippet}
				</Field>
			</div>
		{/if}
		<Field
			id="additional_info"
			label={m.offer_form_message()}
			hint={m.offer_form_message_hint({ count: $form.additional_info.length, max: INFO_MAX })}
			error={errorText($errors.additional_info)}
		>
			{#snippet children(props)}
				<Textarea
					{...props}
					name="additional_info"
					maxlength={INFO_MAX}
					bind:value={$form.additional_info}
				/>
			{/snippet}
		</Field>
	</Card.Content>
</Card.Root>
