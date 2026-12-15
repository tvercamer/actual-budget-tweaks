<script lang="ts">
	import { createLogger } from "@lib/logger";
	import OrderedList from "@features/workflows/portfolio/components/OrderedList.svelte";
	import { KINDS } from "../lib/labels";
	import { insurance, save, setOrder } from "../lib/store.svelte";
	import { plainText } from "../lib/text";
	import type { Todo } from "../lib/types";
	import DueDate from "./DueDate.svelte";
	import Rich from "./Rich.svelte";
	import RowButtons from "./RowButtons.svelte";

	const log = createLogger("insurance");

	const {
		onEdit,
		onDelete,
		onOpen,
	}: {
		onEdit: (todo?: Todo) => void;
		onDelete: (todo: Todo) => void;
		/** Shows the insurance an item is about. */
		onOpen: (policyId: string) => void;
	} = $props();

	const policies = $derived(new Map(insurance.data.policies.map((p) => [p.id, p])));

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
		<OrderedList
			items={insurance.data.todos}
			label={(todo) => plainText(todo.text).slice(0, 60)}
			tall
			onOrder={(ids) => setOrder("todo", ids)}
		>
			{#snippet row(todo: Todo)}
				{@const policy = policies.get(todo.policyId ?? "")}
				<div class="item" data-todo={todo.id}>
					<label class:done={todo.done}>
						<input
							type="checkbox"
							checked={todo.done}
							onchange={(e) => void toggle(todo, e.currentTarget)}
						/>
						<span><Rich text={todo.text} /></span>
					</label>
					{#if policy || todo.due}
						<div class="abt-cluster about">
							{#if policy}
								{@const Icon = KINDS[policy.kind].icon}
								<button type="button" title="Show this insurance" onclick={() => onOpen(policy.id)}
									><Icon size={12} />{policy.name}</button
								>
							{/if}
							{#if todo.due}<DueDate {todo} />{/if}
						</div>
					{/if}
				</div>
				<RowButtons name="item" onEdit={() => onEdit(todo)} onDelete={() => onDelete(todo)} />
			{/snippet}
		</OrderedList>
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
	.item {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--abt-space-2);
		min-width: 0;
		padding: var(--abt-space-2) var(--abt-space-4) var(--abt-space-3) var(--abt-space-2);
	}
	/* In line with the text, past the tick box. */
	.about {
		padding-left: var(--abt-space-5);
	}
	.about button {
		display: inline-flex;
		align-items: center;
		gap: var(--abt-space-2);
		padding: var(--abt-space-1) var(--abt-space-3);
		border: 0;
		border-radius: var(--abt-radius-pill);
		background: var(--abt-ink-2);
		color: inherit;
		font: inherit;
		font-size: var(--abt-text-sm);
		text-align: left;
		cursor: pointer;
	}
	.about button:hover {
		background: var(--abt-ink-3);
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
