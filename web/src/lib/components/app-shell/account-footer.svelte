<script lang="ts">
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import Avatar from '#lib/components/avatar.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { menuHref, profileHref, roleLabel, type Role } from '#lib/navigation.js';
	import { m } from '#lib/paraglide/messages.js';

	let { name, role }: { name: string; role: Role } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- menuHref() resolves the paths -->
<div class="mt-auto flex items-center gap-3 border-t px-1.5 pt-5">
	<a
		href={menuHref(profileHref[role])}
		class="flex min-w-0 flex-1 items-center gap-3 rounded-lg leading-snug text-foreground no-underline hover:text-foreground"
	>
		<Avatar {name} />
		<span class="min-w-0">
			<strong class="block truncate">{name}</strong>
			<span class="text-[15px] text-muted-foreground">{roleLabel[role]()}</span>
		</span>
	</a>
	<!-- Logging out changes state, so it is a POST (to the /logout route that comes with the login). -->
	<form method="POST" action="/logout">
		<Button type="submit" variant="ghost" size="icon-sm" aria-label={m.logout()}>
			<LogOutIcon />
		</Button>
	</form>
</div>
