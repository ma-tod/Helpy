<script lang="ts" module>
	import { type VariantProps, tv } from 'tailwind-variants';
	import { cn, type WithElementRef } from '#lib/utils.js';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	export const buttonVariants = tv({
		base: "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border-[1.5px] font-heading text-base leading-tight font-bold whitespace-nowrap no-underline transition-colors select-none disabled:pointer-events-none disabled:opacity-60 aria-disabled:pointer-events-none aria-disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
		variants: {
			variant: {
				/** Yellow: the one main action of a page or card. */
				default:
					'border-primary bg-primary text-primary-foreground hover:border-primary-hover hover:bg-primary-hover hover:text-primary-foreground disabled:border-primary-disabled disabled:bg-primary-disabled disabled:opacity-100',
				outline:
					'border-control-border bg-card text-foreground hover:bg-background hover:text-foreground',
				/** Black: only on yellow surfaces. */
				dark: 'border-foreground bg-foreground text-white hover:border-dark-hover hover:bg-dark-hover hover:text-white',
				ghost:
					'border-transparent bg-transparent text-foreground hover:bg-ghost-hover hover:text-foreground',
				/** Red: only for deleting and ending. */
				destructive:
					'border-destructive bg-destructive text-destructive-foreground hover:border-destructive-hover hover:bg-destructive-hover hover:text-destructive-foreground',
				'destructive-outline':
					'border-destructive-border bg-card text-destructive-text hover:bg-background hover:text-destructive-text',
				link: 'border-transparent px-0 text-info underline underline-offset-4 hover:text-info-hover'
			},
			size: {
				default: 'min-h-[50px] px-[22px] py-2',
				sm: 'min-h-11 px-4 py-1.5',
				icon: 'size-12',
				'icon-sm': 'size-11 rounded-[12px]'
			}
		},
		compoundVariants: [{ variant: 'link', class: 'min-h-11 px-0' }],
		defaultVariants: {
			variant: 'default',
			size: 'default'
		}
	});

	export type ButtonVariant = VariantProps<typeof buttonVariants>['variant'];
	export type ButtonSize = VariantProps<typeof buttonVariants>['size'];

	export type ButtonProps = WithElementRef<HTMLButtonAttributes> &
		WithElementRef<HTMLAnchorAttributes> & {
			variant?: ButtonVariant;
			size?: ButtonSize;
		};
</script>

<script lang="ts">
	let {
		class: className,
		variant = 'default',
		size = 'default',
		ref = $bindable(null),
		href = undefined,
		type = 'button',
		disabled,
		children,
		...restProps
	}: ButtonProps = $props();
</script>

{#if href}
	<a
		bind:this={ref}
		data-slot="button"
		class={cn(buttonVariants({ variant, size }), className)}
		href={disabled ? undefined : href}
		aria-disabled={disabled}
		role={disabled ? 'link' : undefined}
		tabindex={disabled ? -1 : undefined}
		{...restProps}
	>
		{@render children?.()}
	</a>
{:else}
	<button
		bind:this={ref}
		data-slot="button"
		class={cn(buttonVariants({ variant, size }), className)}
		{type}
		{disabled}
		{...restProps}
	>
		{@render children?.()}
	</button>
{/if}
