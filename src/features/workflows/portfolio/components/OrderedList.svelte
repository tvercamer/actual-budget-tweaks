<script lang="ts" generics="T extends { id: string }">
	import type { Snippet } from "svelte";
	import { Reorder } from "../lib/reorder.svelte";
	import OrderHandle from "./OrderHandle.svelte";

	/** A list put in order by dragging or with the arrow keys. */
	const {
		items,
		label,
		tall = false,
		onOrder,
		row,
	}: {
		items: T[];
		/** What an item is called, for its handle. */
		label: (item: T) => string;
		/** Rows can be several lines, so the handle goes at the first. */
		tall?: boolean;
		onOrder: (ids: string[]) => Promise<void>;
		row: Snippet<[T]>;
	} = $props();

	const reorder = new Reorder(
		() => items.map((item) => item.id),
		(ids) => onOrder(ids),
	);
</script>

<ul>
	{#each items as item (item.id)}
		<li
			class:tall
			class:dragged={reorder.dragged === item.id}
			class:before={reorder.over?.id === item.id && !reorder.over.after}
			class:after={reorder.over?.id === item.id && reorder.over.after}
			ondragover={(e) => reorder.dragOver(e, item.id)}
			ondrop={(e) => reorder.drop(e)}
		>
			{#if items.length > 1}
				<OrderHandle {reorder} id={item.id} label={label(item)} />
			{/if}
			{@render row(item)}
		</li>
	{/each}
</ul>
{#if reorder.failed}
	<p role="alert">Couldn't save the order. Try again.</p>
{/if}

<style>
	ul {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		position: relative;
		display: flex;
		align-items: center;
		font-size: var(--abt-text-md);
	}
	.tall {
		align-items: start;
	}
	.dragged {
		opacity: 0.4;
	}
	.before::after,
	.after::after {
		content: "";
		position: absolute;
		left: 0;
		right: 0;
		height: 2px;
		background: var(--abt-accent);
		pointer-events: none;
	}
	.before::after {
		top: -3px;
	}
	.after::after {
		bottom: -3px;
	}
	p {
		margin: 0;
		font-size: var(--abt-text-base);
		color: var(--color-errorText);
	}
</style>
