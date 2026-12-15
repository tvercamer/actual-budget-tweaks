<script lang="ts">
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import { newId } from "@features/workflows/portfolio/lib/store.svelte";
	import { insurance, save } from "../lib/store.svelte";
	import type { Todo } from "../lib/types";

	const { todo, onClose }: { todo?: Todo; onClose: () => void } = $props();

	// svelte-ignore state_referenced_locally
	const draft = $state<Todo>(
		todo
			? { ...todo }
			: { id: newId(), text: "", done: false, policyId: null, due: "", createdAt: Date.now() },
	);
	const policies = $derived(insurance.data.policies);
</script>

<FormDialog
	title={todo ? "Edit item" : "Add item to check"}
	valid={!!draft.text.trim()}
	onSubmit={() => save("todo", { ...$state.snapshot(draft), text: draft.text.trim() })}
	{onClose}
>
	<Field label="What to check" hint="You can write **bold** and [links](https://example.com)." wide>
		<textarea class="abt-input" rows="4" bind:value={draft.text}></textarea>
	</Field>
	<Field label="Insurance (optional)">
		<select class="abt-input" bind:value={draft.policyId}>
			<option value={null}>Not linked</option>
			{#each policies as policy (policy.id)}
				<option value={policy.id}>{policy.name}</option>
			{/each}
			{#if draft.policyId && !policies.some((policy) => policy.id === draft.policyId)}
				<option value={draft.policyId}>Insurance not found</option>
			{/if}
		</select>
	</Field>
	<Field
		label="Remind me on (optional)"
		hint="You get a notification in Actual from this day, once a day until you tick it off."
	>
		<input class="abt-input" type="date" bind:value={draft.due} />
	</Field>
</FormDialog>

<style>
	/* An input's height is for one line. */
	textarea {
		height: auto;
		padding: var(--abt-space-3);
		line-height: 1.5;
		resize: vertical;
	}
</style>
