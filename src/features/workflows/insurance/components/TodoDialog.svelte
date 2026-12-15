<script lang="ts">
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import { newId } from "@features/workflows/portfolio/lib/store.svelte";
	import { save } from "../lib/store.svelte";
	import type { Todo } from "../lib/types";

	const { todo, onClose }: { todo?: Todo; onClose: () => void } = $props();

	// svelte-ignore state_referenced_locally
	const draft = $state<Todo>(
		todo ? { ...todo } : { id: newId(), text: "", done: false, createdAt: Date.now() },
	);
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
