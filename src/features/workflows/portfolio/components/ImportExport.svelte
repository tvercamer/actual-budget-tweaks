<script lang="ts">
	import { downloadText } from "@lib/dom/download";
	import { onOutsideClick } from "@lib/dom/popover";
	import { decimalMark } from "@lib/format/currency";
	import { isoDate } from "@lib/format/months";
	import { Download, Upload } from "@lucide/svelte";
	import {
		assetsCsv,
		parseFile,
		planImport,
		transactionsCsv,
		type ImportPlan,
		type ParsedFile,
	} from "../lib/csv";
	import { baseCurrency, newId, portfolio } from "../lib/store.svelte";

	/** The header's export and import buttons. `onProblem` gets why a chosen file can't be read, or nothing once it can. */
	const {
		onImport,
		onProblem,
	}: { onImport: (plan: ImportPlan) => void; onProblem: (message: string) => void } = $props();

	const data = $derived(portfolio.data);

	function exportCsv(name: string, write: typeof assetsCsv) {
		const text = write($state.snapshot(data), baseCurrency(), decimalMark());
		downloadText(`portfolio-${name}-${isoDate()}.csv`, text, "text/csv;charset=utf-8");
	}

	let open = $state(false);
	let menu: HTMLDivElement;
	$effect(() => {
		if (open) {
			return onOutsideClick(menu, () => (open = false));
		}
	});

	let picker: HTMLInputElement;
	async function readFiles() {
		const files = [...(picker.files ?? [])];
		// Emptied, so choosing the corrected file again counts as a change.
		picker.value = "";
		onProblem("");
		const parsed: ParsedFile[] = [];
		for (const file of files) {
			const found = await file.text().then(
				(text) => parseFile(file.name, text),
				() => null,
			);
			if (!found) {
				onProblem(
					`${file.name} doesn't look like portfolio assets or transactions. Export a file to see the columns it needs.`,
				);
				return;
			}
			parsed.push(found);
		}
		if (!parsed.length) {
			return;
		}
		onImport(
			planImport(parsed, $state.snapshot(data), {
				base: baseCurrency(),
				newId,
				now: Date.now(),
				actualAccounts: $state.snapshot(portfolio.actualAccounts),
			}),
		);
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === "Escape") {
			open = false;
		}
	}}
/>

{#snippet item(label: string, name: string, write: typeof assetsCsv, disabled: boolean)}
	<button
		type="button"
		class="abt-menu__item"
		role="menuitem"
		{disabled}
		onclick={() => {
			open = false;
			exportCsv(name, write);
		}}>{label}</button
	>
{/snippet}

<div class="export" bind:this={menu}>
	<button
		type="button"
		class="abt-btn"
		title="CSV files with everyone's records, as a copy or to edit in a spreadsheet"
		aria-haspopup="menu"
		aria-expanded={open}
		disabled={portfolio.status !== "ready" || !data.assets.length}
		onclick={() => (open = !open)}><Upload size={14} />Export</button
	>
	{#if open}
		<div class="abt-popover abt-menu menu" role="menu" aria-label="Export">
			{@render item("Assets", "assets", assetsCsv, !data.assets.length)}
			{@render item("Transactions", "transactions", transactionsCsv, !data.transactions.length)}
		</div>
	{/if}
</div>
<button
	type="button"
	class="abt-btn"
	title="Adds new rows and updates the ones already here. You see what changes before anything is saved."
	disabled={portfolio.status !== "ready"}
	onclick={() => picker.click()}><Download size={14} />Import</button
>
<input
	bind:this={picker}
	type="file"
	accept=".csv,text/csv"
	multiple
	hidden
	aria-label="CSV files to import"
	onchange={() => void readFiles()}
/>

<style>
	.export {
		position: relative;
	}
	.menu {
		position: absolute;
		top: calc(100% + var(--abt-space-2));
		right: 0;
		z-index: 5;
		min-width: 140px;
	}
</style>
