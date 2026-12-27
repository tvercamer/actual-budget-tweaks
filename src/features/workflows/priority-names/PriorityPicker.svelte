<script lang="ts">
	import { priorityNames } from "@lib/actual/templates/priority-names.svelte";
	import { watchDom } from "@lib/dom/dom-watcher";

	const { input }: { input: HTMLInputElement } = $props();

	// svelte-ignore state_referenced_locally
	let value = $state(input.value);
	const named = $derived(priorityNames.known());
	const current = $derived(Number(value));

	const read = () => (value = input.value);

	$effect(() => {
		// Once Actual has taken the number in, as it turns some down.
		const typed = () => requestAnimationFrame(read);
		input.addEventListener("input", typed);
		// Actual keeps the same field when another automation is selected.
		const stop = watchDom(read);
		return () => {
			input.removeEventListener("input", typed);
			stop();
		};
	});

	function pick(priority: string) {
		// The prototype's setter: React replaces the field's own, and misses changes made through it.
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
			input,
			priority,
		);
		input.dispatchEvent(new Event("input", { bubbles: true }));
	}
</script>

{#if named.length}
	<select
		class="abt-input abt-priority-picker"
		aria-label="Priority name"
		{value}
		onchange={(e) => pick(e.currentTarget.value)}
	>
		{#if !named.includes(current)}
			<option {value}>No name</option>
		{/if}
		{#each named as priority (priority)}
			<option value={String(priority)}>{priorityNames.title(priority)}</option>
		{/each}
	</select>
{/if}

<style>
	.abt-priority-picker {
		max-width: 200px;
		text-overflow: ellipsis;
	}
</style>
