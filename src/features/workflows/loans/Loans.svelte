<script lang="ts">
	import { closeOverlayPage, reloadOnOutsideChange } from "@features/core/overlay-page";
	import ConfirmDialog from "@features/workflows/portfolio/components/ConfirmDialog.svelte";
	import { toTable } from "@features/workflows/enhanced-schedules/lib/table";
	import { readWorkbook, type Workbook } from "@features/workflows/enhanced-schedules/lib/xlsx";
	import { loadDatePrefs } from "@lib/format/date-format.svelte";
	import { createLogger } from "@lib/logger";
	import { ArrowLeft, FileUp } from "@lucide/svelte";
	import { onMount } from "svelte";
	import ImportDialog from "./components/ImportDialog.svelte";
	import LoanDetail from "./components/LoanDetail.svelte";
	import LoanDialog from "./components/LoanDialog.svelte";
	import LoanList from "./components/LoanList.svelte";
	import { change, load, loans, remove, reset } from "./lib/store.svelte";
	import type { Loan } from "./lib/types";

	const log = createLogger("loans");

	type Dialog =
		| { kind: "import"; file: string; workbook: Workbook }
		| { kind: "edit"; loan: Loan }
		| { kind: "delete"; loan: Loan };
	let dialog = $state.raw<Dialog | null>(null);
	const close = () => (dialog = null);
	let problem = $state("");

	const loan = $derived(loans.all.find(({ id }) => id === loans.shown) ?? loans.all[0]);

	onMount(() => {
		reset();
		void loadDatePrefs();
		void load();
		return reloadOnOutsideChange(() => void load());
	});

	let picker: HTMLInputElement;
	async function readFile() {
		const file = picker.files?.[0];
		if (!file) {
			return;
		}
		problem = "";
		try {
			const workbook = await readWorkbook(await file.arrayBuffer());
			if (workbook.sheets.some((sheet) => toTable(sheet.rows))) {
				dialog = { kind: "import", file: file.name, workbook };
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

	async function setHidden(loan: Loan, hidden: boolean) {
		problem = "";
		try {
			await change(loan, { hidden });
		} catch (err) {
			log.error("failed to save", err);
			problem = "Couldn't save this to the budget. Try again.";
		}
	}
</script>

<input
	bind:this={picker}
	type="file"
	accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
	hidden
	aria-label="Repayment table to import"
	onchange={() => void readFile()}
/>

<div class="loans">
	<header class="abt-controls-quiet">
		<div class="abt-cluster">
			<button
				type="button"
				class="abt-btn abt-btn--icon abt-btn--ghost"
				aria-label="Back to Reports"
				onclick={closeOverlayPage}><ArrowLeft size={16} /></button
			>
			<h2>Loans</h2>
		</div>
		<button
			type="button"
			class="abt-btn abt-tone-accent"
			disabled={loans.status !== "ready"}
			onclick={() => picker.click()}><FileUp size={14} />Import from Excel</button
		>
	</header>

	<div class="body">
		<div class="content">
			{#if problem}
				<p class="problem" role="alert">{problem}</p>
			{/if}
			{#if loans.status === "loading"}
				<span class="abt-skeleton" style:height="84px" aria-label="Loading loans"></span>
				<span class="abt-skeleton" style:height="240px"></span>
			{:else if loans.status === "failed"}
				<p class="problem" role="alert">Couldn't read the loans from this budget.</p>
				<div>
					<button type="button" class="abt-btn" onclick={() => void load()}>Try again</button>
				</div>
			{:else}
				{#each loans.unsplit as waiting (waiting.id)}
					<section class="abt-card start" aria-label={waiting.name}>
						<h3>{waiting.name} is in your schedules</h3>
						<p>
							It only has {waiting.partial?.role === "total"
								? "what you pay each time"
								: "the capital of each payment"}. Fill in the loan's yearly rate to split it into
							capital and interest, or import the bank's table from Excel.
						</p>
						<div class="abt-cluster">
							<button
								type="button"
								class="abt-btn"
								onclick={() => (dialog = { kind: "edit", loan: waiting })}>Fill in the rate</button
							>
							<button type="button" class="abt-btn" onclick={() => picker.click()}
								>Import from Excel</button
							>
							<button
								type="button"
								class="abt-btn abt-btn--ghost"
								onclick={() => void setHidden(waiting, true)}>Not a loan</button
							>
						</div>
					</section>
				{/each}
				{#if !loans.all.length && !loans.unsplit.length}
					<section class="abt-card start">
						<h3>No loans in your schedules yet</h3>
						<p>
							Loans whose payments you import from Excel in Enhanced Schedules show here by
							themselves. You can also import your bank's repayment table (aflossingstabel, tableau
							d'amortissement) only for this report. It needs a date, the interest and the capital
							of each payment.
						</p>
						<div class="abt-cluster">
							<button type="button" class="abt-btn" onclick={() => picker.click()}
								>Import from Excel</button
							>
						</div>
					</section>
				{/if}
				{#if loans.all.length > 1}
					<LoanList shown={loan.id} />
				{/if}
				{#if loan}
					{#key loan.id}
						<LoanDetail
							{loan}
							onEdit={() => (dialog = { kind: "edit", loan })}
							onRemove={() =>
								loan.scheduled ? void setHidden(loan, true) : (dialog = { kind: "delete", loan })}
						/>
					{/key}
				{/if}
				{#if loans.hidden.length}
					<p class="abt-cluster hidden">
						Hidden:
						{#each loans.hidden as other (other.id)}
							<button
								type="button"
								class="abt-btn abt-btn--sm"
								onclick={() => void setHidden(other, false)}>Show {other.name}</button
							>
						{/each}
					</p>
				{/if}
			{/if}
		</div>
	</div>
</div>

{#if dialog?.kind === "import"}
	<ImportDialog file={dialog.file} workbook={dialog.workbook} onClose={close} />
{:else if dialog?.kind === "edit"}
	<LoanDialog loan={dialog.loan} onClose={close} />
{:else if dialog?.kind === "delete"}
	{@const { id, name } = dialog.loan}
	<ConfirmDialog
		title="Delete {name}?"
		message="It's removed from this report for everyone who uses the budget. Your schedules and transactions stay."
		onConfirm={() => remove(id)}
		onClose={close}
	/>
{/if}

<style>
	.loans {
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
		justify-content: space-between;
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
	p {
		margin: 0;
		line-height: 1.5;
	}
	.problem {
		color: var(--color-errorText);
	}
	.hidden {
		color: var(--abt-muted);
	}
	.start {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-4);
		max-width: 640px;
	}
	h3 {
		margin: 0;
		font-size: var(--abt-text-xl);
		font-weight: 600;
	}
</style>
