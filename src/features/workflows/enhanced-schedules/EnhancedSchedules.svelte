<script lang="ts">
	import { reloadOnOutsideChange } from "@features/core/overlay-page";
	import ConfirmDialog from "@features/workflows/portfolio/components/ConfirmDialog.svelte";
	import { loadDatePrefs } from "@lib/format/date-format.svelte";
	import { createLogger } from "@lib/logger";
	import { Download } from "@lucide/svelte";
	import { onMount } from "svelte";
	import ImportDialog from "./components/ImportDialog.svelte";
	import PlanCard from "./components/PlanCard.svelte";
	import { load, openEntries, planned, removePlan, reset } from "./lib/store.svelte";
	import { toTable } from "./lib/table";
	import type { Plan } from "./lib/types";
	import { readWorkbook, type Workbook } from "./lib/xlsx";

	const log = createLogger("enhanced-schedules");

	/** The last file read, kept so another of its columns can be imported without choosing it again. */
	let source = $state.raw<{ file: string; workbook: Workbook } | null>(null);
	let importing = $state(false);
	let removing = $state.raw<Plan | null>(null);
	let problem = $state("");

	onMount(() => {
		reset();
		void loadDatePrefs();
		void load();
		return reloadOnOutsideChange(() => {
			// A save reloads when it's done; what's half written shouldn't show before that.
			if (!planned.progress) {
				void load();
			}
		});
	});

	let picker: HTMLInputElement;
	async function readFile() {
		const file = picker.files?.[0];
		problem = "";
		if (!file) {
			return;
		}
		try {
			const workbook = await readWorkbook(await file.arrayBuffer());
			if (workbook.sheets.some((sheet) => toTable(sheet.rows))) {
				source = { file: file.name, workbook };
				importing = true;
			} else {
				problem = `No worksheet in ${file.name} has a table with a row of column names.`;
			}
		} catch (err) {
			log.warn("couldn't read the file", err);
			problem = `${file.name} can't be read. Save it as an Excel workbook (.xlsx) without a password.`;
		}
		// Emptied, so choosing the corrected file again counts as a change.
		picker.value = "";
	}
</script>

<div class="page">
	<header class="abt-controls-quiet">
		<h2>Enhanced Schedules</h2>
		<div class="actions">
			{#if source}
				<button
					type="button"
					class="abt-btn"
					disabled={planned.status !== "ready"}
					onclick={() => (importing = true)}>Import more from {source.file}</button
				>
			{/if}
			<button
				type="button"
				class="abt-btn abt-tone-accent"
				title="You see what an import changes before anything is saved."
				disabled={planned.status !== "ready"}
				onclick={() => picker.click()}><Download size={14} />Import Excel file</button
			>
			<input
				bind:this={picker}
				type="file"
				accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
				hidden
				aria-label="Excel file to import"
				onchange={() => void readFile()}
			/>
		</div>
	</header>

	<div class="body">
		<div class="content">
			{#if problem}
				<p class="problem" role="alert">{problem}</p>
			{/if}
			{#if planned.status === "loading"}
				<span class="abt-skeleton" style:height="140px" aria-label="Loading schedules"></span>
			{:else if planned.status === "failed"}
				<p class="problem" role="alert">Couldn't read the schedules from this budget.</p>
				<div>
					<button type="button" class="abt-btn" onclick={() => void load()}>Try again</button>
				</div>
			{:else if planned.plans.length}
				<div class="plans">
					{#each planned.plans as plan (plan.id)}
						<PlanCard {plan} onDelete={() => (removing = plan)} />
					{/each}
				</div>
			{:else}
				<section class="abt-card start">
					<h3>Schedule payments from a spreadsheet</h3>
					<p>
						For payments whose amount changes each time, such as a loan's. Choose the worksheet, the
						columns with the dates and amounts, and the account and category they belong to. Each
						payment becomes a schedule in Actual, and past ones are ignored.
					</p>
					<div>
						<button type="button" class="abt-btn" onclick={() => picker.click()}
							>Choose an Excel file</button
						>
					</div>
				</section>
			{/if}
		</div>
	</div>
</div>

{#if importing && source}
	<ImportDialog {...source} onClose={() => (importing = false)} />
{:else if removing}
	{@const plan = removing}
	<ConfirmDialog
		title="Remove {plan.name}?"
		confirmLabel="Remove"
		message="Its {openEntries(plan)
			.length} upcoming schedules are deleted from Actual. Transactions and past payments stay."
		onConfirm={() => removePlan(plan)}
		onClose={() => (removing = null)}
	/>
{/if}

<style>
	.page {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		overflow: hidden;
		/* Transparent so the Background Pattern setting (painted on ancestors) shows through. */
		background: transparent;
		color: var(--color-pageText);
	}
	/* Portfolio's header, so ABT's pages share one. */
	header {
		display: flex;
		flex-wrap: wrap;
		flex-shrink: 0;
		align-items: center;
		gap: var(--abt-space-3) var(--abt-space-5);
		box-sizing: border-box;
		min-height: var(--abt-panel-header-height);
		padding: var(--abt-space-3) var(--abt-page-gutter);
		border-bottom: 1px solid var(--abt-panel-border);
	}
	h2 {
		margin: 0;
		font-size: var(--abt-text-xl);
		font-weight: 600;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abt-space-3);
		margin-left: auto;
	}
	.body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	.content {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-5);
		padding: var(--abt-space-5) var(--abt-page-gutter)
			calc(var(--abt-space-6) + var(--abt-page-bottom));
	}
	.plans {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(360px, 100%), 1fr));
		align-items: start;
		gap: var(--abt-space-5);
	}
	p {
		margin: 0;
		line-height: 1.5;
	}
	h3 {
		margin: 0;
		font-size: var(--abt-text-xl);
		font-weight: 600;
	}
	.problem {
		color: var(--color-errorText);
	}
	.start {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-4);
		max-width: 560px;
	}
</style>
