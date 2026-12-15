<script lang="ts">
	import { formatDate } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import { Bell } from "@lucide/svelte";
	import { isDue } from "../lib/reminders";
	import type { Todo } from "../lib/types";

	/** When an item to check comes up, marked once it has. */
	const { todo }: { todo: Todo } = $props();

	const due = $derived(isDue(todo, isoDate()));
</script>

<span class:due>
	<Bell size={12} />
	{due ? "Due since" : "Reminder on"}
	{formatDate(todo.due)}
</span>

<style>
	span {
		display: inline-flex;
		align-items: center;
		gap: var(--abt-space-2);
		padding: var(--abt-space-1) var(--abt-space-3);
		border-radius: var(--abt-radius-pill);
		background: var(--abt-ink-2);
		font-size: var(--abt-text-sm);
		white-space: nowrap;
	}
	.due {
		background: var(--abt-warning-2);
		font-weight: 500;
	}
</style>
