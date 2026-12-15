<script lang="ts">
	import { createLogger } from "@lib/logger";
	import { insurance, save } from "../lib/store.svelte";
	import type { Todo } from "../lib/types";
	import Rich from "./Rich.svelte";
	import RowButtons from "./RowButtons.svelte";

	const log = createLogger("insurance");

	const { onEdit, onDelete }: { onEdit: (todo?: Todo) => void; onDelete: (todo: Todo) => void } =
		$props();

	let failed = $state(false);

	async function toggle(todo: Todo, box: HTMLInputElement) {
		failed = false;
		try {
			await save("todo", { ...$state.snapshot(todo), done: box.checked });
		} catch (err) {
			log.error("failed to save an item", err);
			box.checked = todo.done;
			failed = true;
		}
	}
</script>

<section class="abt-card abt-stack abt-gap-4">
	<div class="abt-repel">
		<h3>To check</h3>
		<button type="button" class="abt-btn abt-btn--sm" onclick={() => onEdit()}>Add item</button>
	</div>
	{#if failed}
		<p class="problem" role="alert">Couldn't save this to the budget. Try again.</p>
	{/if}
	{#if insurance.data.todos.length}
		<ul>
			{#each insurance.data.todos as todo (todo.id)}
				<li>
					<label class:done={todo.done}>
						<input
							type="checkbox"
							checked={todo.done}
							onchange={(e) => void toggle(todo, e.currentTarget)}
						/>
						<span><Rich text={todo.text} /></span>
					</label>
					<RowButtons name="item" onEdit={() => onEdit(todo)} onDelete={() => onDelete(todo)} />
				</li>
			{/each}
		</ul>
	{:else}
		<p>Questions for your insurer, or cover you still need to look into.</p>
	{/if}
</section>

<style>
	h3,
	p {
		margin: 0;
	}
	h3 {
		font-size: var(--abt-text-lg);
		font-weight: 600;
	}
	p {
		font-size: var(--abt-text-base);
		color: var(--abt-muted);
	}
	.problem {
		color: var(--color-errorText);
	}
	ul {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: var(--abt-space-4);
	}
	label {
		display: flex;
		align-items: start;
		gap: var(--abt-space-3);
		font-size: var(--abt-text-md);
		line-height: 1.5;
	}
	label.done span {
		color: var(--abt-muted);
		text-decoration: line-through;
	}
	input {
		flex-shrink: 0;
		margin: var(--abt-space-2) 0 0;
		accent-color: var(--abt-accent);
	}
</style>
