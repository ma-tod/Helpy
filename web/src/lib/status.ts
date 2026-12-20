import CheckIcon from '@lucide/svelte/icons/check';
import CircleDashedIcon from '@lucide/svelte/icons/circle-dashed';
import CirclePlayIcon from '@lucide/svelte/icons/circle-play';
import CircleStopIcon from '@lucide/svelte/icons/circle-stop';
import ClockIcon from '@lucide/svelte/icons/clock';
import EyeIcon from '@lucide/svelte/icons/eye';
import EyeOffIcon from '@lucide/svelte/icons/eye-off';
import LockIcon from '@lucide/svelte/icons/lock';
import SendIcon from '@lucide/svelte/icons/send';
import Undo2Icon from '@lucide/svelte/icons/undo-2';
import XIcon from '@lucide/svelte/icons/x';
import type { Component } from 'svelte';
import { m } from '#lib/paraglide/messages.js';

export type StatusTone = 'open' | 'forwarded' | 'success' | 'rejected' | 'ended';

export interface Status {
	label: () => string;
	icon: Component;
	tone: StatusTone;
}

/** Every status shown in the UI: always color, icon and word together. */
export const statuses = {
	// offers
	waiting_for_school: { label: m.status_waiting_for_school, icon: ClockIcon, tone: 'open' },
	forwarded: { label: m.status_forwarded, icon: SendIcon, tone: 'forwarded' },
	accepted: { label: m.status_accepted, icon: CheckIcon, tone: 'success' },
	declined: { label: m.status_declined, icon: XIcon, tone: 'rejected' },
	withdrawn: { label: m.status_withdrawn, icon: Undo2Icon, tone: 'ended' },
	// requests
	open: { label: m.status_open, icon: CircleDashedIcon, tone: 'open' },
	closed: { label: m.status_closed, icon: LockIcon, tone: 'ended' },
	placed: { label: m.status_placed, icon: CheckIcon, tone: 'success' },
	hidden: { label: m.status_hidden, icon: EyeOffIcon, tone: 'ended' },
	public: { label: m.status_public, icon: EyeIcon, tone: 'success' },
	// partnerships
	active: { label: m.status_active, icon: CirclePlayIcon, tone: 'success' },
	ended: { label: m.status_ended, icon: CircleStopIcon, tone: 'ended' },
	// accounts and reports
	awaiting_approval: { label: m.status_awaiting_approval, icon: ClockIcon, tone: 'open' },
	approved: { label: m.status_approved, icon: CheckIcon, tone: 'success' },
	rejected: { label: m.status_declined, icon: XIcon, tone: 'rejected' },
	awaiting_review: { label: m.status_awaiting_review, icon: ClockIcon, tone: 'open' }
} satisfies Record<string, Status>;

export type StatusKey = keyof typeof statuses;
