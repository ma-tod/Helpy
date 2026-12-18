import { getLocale } from '#lib/paraglide/runtime.js';

/** Up to two initials for the avatar */
export function initials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
	return picked.map((word) => word[0].toUpperCase()).join('');
}

/** "Maths and English" / "Mathe und Englisch" in the current language. */
export function formatList(items: string[], locale: string = getLocale()): string {
	return new Intl.ListFormat(locale, { type: 'conjunction' }).format(items);
}

/** Hours in the current language, e.g. 1.5 -> "1,5" in German. */
export function formatHours(hours: number, locale: string = getLocale()): string {
	return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(hours);
}

/** One block per hour, a half block for a remaining half hour (rounded to the nearest half). */
export function hourBlocks(hours: number): ('full' | 'half')[] {
	const halves = Math.max(0, Math.round(hours * 2));
	const blocks: ('full' | 'half')[] = Array.from({ length: Math.floor(halves / 2) }, () => 'full');
	if (halves % 2) blocks.push('half');
	return blocks;
}
