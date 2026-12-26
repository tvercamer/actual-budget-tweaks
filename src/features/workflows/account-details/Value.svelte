<script lang="ts">
	import Rich from "@features/workflows/insurance/components/Rich.svelte";
	import { Check, Copy, Eye, EyeOff } from "@lucide/svelte";
	import { maskCardNumber, toCopy } from "./details";

	/** One detail, with a button to copy it. */
	const {
		label,
		value,
		note = "",
		kind = "text",
	}: {
		label: string;
		value: string;
		note?: string;
		/** A card's number stays masked until it's asked for. */
		kind?: "text" | "number" | "card" | "rich";
	} = $props();

	let shown = $state(false);
	let copied = $state(false);
	const masked = $derived(kind === "card" ? maskCardNumber(value) : null);
	// Browsers only have it on a secure address.
	const canCopy = !!navigator.clipboard;

	async function copy() {
		await navigator.clipboard.writeText(toCopy(value));
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}
</script>

<div class="row">
	<dt>{label}</dt>
	<dd>
		<span class="value" class:number={kind === "number" || kind === "card"}>
			{#if kind === "rich"}<Rich text={value} />{:else}{masked && !shown ? masked : value}{/if}
		</span>
		{#if note}<span class="note">{note}</span>{/if}
	</dd>
	<div class="actions">
		{#if masked}
			<button
				type="button"
				class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
				aria-label="{shown ? 'Hide' : 'Show'} {label}"
				title={shown ? "Hide" : "Show"}
				onclick={() => (shown = !shown)}
			>
				{#if shown}<EyeOff size={14} />{:else}<Eye size={14} />{/if}
			</button>
		{/if}
		{#if canCopy && value}
			<button
				type="button"
				class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
				aria-label="{copied ? 'Copied' : 'Copy'} {label}"
				title={copied ? "Copied" : "Copy"}
				onclick={copy}
			>
				{#if copied}<Check size={14} />{:else}<Copy size={14} />{/if}
			</button>
		{/if}
	</div>
</div>

<style>
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		column-gap: var(--abt-space-3);
		padding: var(--abt-space-3) 0;
	}
	.row + :global(.row) {
		border-top: 1px solid var(--abt-line);
	}
	dt {
		grid-column: 1;
		font-size: var(--abt-text-sm);
		font-weight: 500;
		color: var(--abt-muted);
	}
	dd {
		grid-column: 1;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--abt-space-1) var(--abt-space-4);
		margin: 0;
	}
	.value {
		font-size: var(--abt-text-lg);
		overflow-wrap: anywhere;
		user-select: text;
	}
	.number {
		font-variant-numeric: tabular-nums;
	}
	.note {
		font-size: var(--abt-text-base);
		color: var(--abt-muted);
	}
	.actions {
		grid-row: 1 / span 2;
		grid-column: 2;
		display: flex;
	}
</style>
