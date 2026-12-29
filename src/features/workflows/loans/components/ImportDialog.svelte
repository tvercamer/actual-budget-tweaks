<script lang="ts">
	import { amountToCents, fmtMoney } from "@lib/format/currency";
	import { formatDate, loadDatePrefs } from "@lib/format/date-format.svelte";
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import { newId } from "@features/workflows/portfolio/lib/store.svelte";
	import { toTable } from "@features/workflows/enhanced-schedules/lib/table";
	import type { Workbook } from "@features/workflows/enhanced-schedules/lib/xlsx";
	import { untrack } from "svelte";
	import { fmtRate } from "../lib/labels";
	import { yearlyRate } from "../lib/repay";
	import { loans, save, show } from "../lib/store.svelte";
	import { guessColumns, readLoanTable, type Columns } from "../lib/tables";
	import type { LoanRecord } from "../lib/types";

	const { file, workbook, onClose }: { file: string; workbook: Workbook; onClose: () => void } =
		$props();

	let dayFirst = $state(true);
	void loadDatePrefs().then((prefs) => (dayFirst = !prefs.dateFormat.startsWith("MM")));

	/** Each worksheet with a table can be a loan; one without interest and capital starts off. */
	const sheets = untrack(() =>
		workbook.sheets.flatMap(({ name, rows }) => {
			const table = toTable(rows);
			return table ? [{ sheet: name, table }] : [];
		}),
	);
	const known = untrack(() =>
		sheets.map(({ sheet }) => {
			const same = [...loans.all, ...loans.unsplit, ...loans.hidden].filter(
				(loan) => loan.sheet === sheet,
			);
			return same.length === 1 ? same[0] : null;
		}),
	);
	const choices = $state(
		untrack(() =>
			sheets.map(({ sheet, table }, i) => {
				const columns = guessColumns(table);
				return {
					on: !!(columns.date && columns.interest && columns.capital),
					name: known[i]?.name ?? sheet,
					columns,
				};
			}),
		),
	);
	const FIELDS: { key: keyof Columns; label: string; optional?: boolean }[] = [
		{ key: "date", label: "Date" },
		{ key: "interest", label: "Interest" },
		{ key: "capital", label: "Capital" },
		{ key: "balance", label: "Still owed (optional)", optional: true },
	];

	const reads = $derived(
		sheets.map(({ table }, i) =>
			readLoanTable(table, choices[i].columns, {
				toMinor: amountToCents,
				date1904: workbook.date1904,
				dayFirst,
			}),
		),
	);
	const chosen = $derived(choices.flatMap((choice, i) => (choice.on ? [i] : [])));
	const valid = $derived(
		chosen.length > 0 && chosen.every((i) => reads[i] && choices[i].name.trim()),
	);

	async function submit() {
		const now = Date.now();
		const next = chosen.map((i): LoanRecord => {
			const { opening, payments } = reads[i]!;
			const saved = known[i];
			// A new table after an early repayment starts later: what was borrowed stays the same.
			const borrowed = Math.max(saved?.borrowed ?? 0, opening);
			return {
				id: saved?.id ?? newId(),
				name: choices[i].name.trim(),
				fee: saved?.fee ?? "mortgage",
				borrowed,
				rate: saved?.rate ?? null,
				extras: $state.snapshot(saved?.extras) ?? [],
				keep: saved?.keep ?? "payment",
				hidden: false,
				opening,
				payments,
				file,
				sheet: sheets[i].sheet,
				createdAt: saved?.createdAt ?? now + i,
			};
		});
		await save(next);
		show(next[0].id);
	}
</script>

<FormDialog title="Import from {file}" submitLabel="Import" {valid} onSubmit={submit} {onClose}>
	{#each sheets as { sheet, table }, i (sheet)}
		{@const choice = choices[i]}
		{@const read = reads[i]}
		<section aria-label={sheet}>
			<label class="on">
				<input type="checkbox" bind:checked={choice.on} />
				<strong>{sheet}</strong>
				{#if known[i]}<span class="quiet"
						>{known[i].scheduled
							? `Adds the history of ${known[i].name}; your schedules stay leading`
							: `Updates ${known[i].name}`}</span
					>{/if}
			</label>
			{#if choice.on}
				<div class="fields">
					<Field label="Name" wide>
						<input class="abt-input" bind:value={choice.name} />
					</Field>
					{#each FIELDS as { key, label, optional } (key)}
						<Field {label}>
							<select class="abt-input" bind:value={choice.columns[key]}>
								<option value="" disabled={!optional}
									>{optional ? "None" : "Choose a column"}</option
								>
								{#each table.columns as column (column.index)}
									<option value={column.name}>{column.name}</option>
								{/each}
							</select>
						</Field>
					{/each}
				</div>
				{#if read}
					<p>
						{read.payments.length} payments from {formatDate(read.payments[0].date)} to
						{formatDate(read.payments[read.payments.length - 1].date)},
						<span class="abt-privacy-number">{fmtMoney(read.opening)}</span> at {fmtRate(
							yearlyRate(read.opening, read.payments),
						)} a year.
					</p>
					{#if read.mismatches}
						<p class="warning">
							What's still owed differs from the capital paid in {read.mismatches} of these rows. Check
							that the columns are the right ones.
						</p>
					{/if}
					{#if read.undated}
						<p class="quiet">
							{read.undated === 1 ? "1 row has" : `${read.undated} rows have`} no date that can be read,
							so {read.undated === 1 ? "it's" : "they're"} left out.
						</p>
					{/if}
				{:else}
					<p class="quiet">Choose the columns to see this loan.</p>
				{/if}
			{/if}
		</section>
	{/each}
</FormDialog>

<style>
	section {
		grid-column: 1 / -1;
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-4);
	}
	section + section {
		padding-top: var(--abt-space-4);
		border-top: 1px solid var(--abt-line);
	}
	.on {
		display: flex;
		align-items: center;
		gap: var(--abt-space-3);
	}
	input[type="checkbox"] {
		margin: 0;
		accent-color: var(--abt-accent);
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-items: start;
		gap: var(--abt-space-4);
	}
	.quiet {
		color: var(--abt-muted);
	}
	.warning {
		padding: var(--abt-space-3) var(--abt-space-4);
		border-radius: var(--abt-radius);
		background: var(--abt-warning-1);
	}
</style>
