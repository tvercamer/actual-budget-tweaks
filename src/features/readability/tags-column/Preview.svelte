<script lang="ts">
	import PreviewPair from "../previews/PreviewPair.svelte";

	const ROWS = [
		{ note: "Dinner with Sam", tag: "food" },
		{ note: "Train tickets", tag: "trip" },
	];
</script>

<PreviewPair>
	{#snippet sample(on)}
		<div class="table" class:split={on}>
			<span class="head">Notes</span>
			{#if on}<span class="head">Tags</span>{/if}
			{#each ROWS as { note, tag } (tag)}
				<span class="cell">
					{note}
					{#if !on}<span class="tag">#{tag}</span>{/if}
				</span>
				{#if on}<span class="cell"><span class="tag">#{tag}</span></span>{/if}
			{/each}
		</div>
	{/snippet}
</PreviewPair>

<style>
	.table {
		display: grid;
		border: 1px solid var(--color-tableBorder);
		border-radius: var(--abt-radius-sm);
		background: var(--color-tableBackground);
		font-size: var(--abt-text-xs);
		color: var(--color-tableText);
		white-space: nowrap;
	}

	.table.split {
		grid-template-columns: 1fr auto;
	}

	.head,
	.cell {
		padding: var(--abt-space-2) var(--abt-space-3);
	}

	.head {
		color: var(--color-tableHeaderText);
	}

	.cell {
		border-top: 1px solid var(--color-tableBorder);
	}

	.tag {
		padding: 1px 6px;
		border-radius: var(--abt-radius-sm);
		background: var(--abt-accent-2);
		color: var(--abt-accent-text);
	}
</style>
