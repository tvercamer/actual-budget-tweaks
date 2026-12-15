<script lang="ts">
	import CategoryPicker from "@lib/components/CategoryPicker.svelte";
	import Picker from "@lib/components/Picker.svelte";
	import { amountToCents, fmtMoney } from "@lib/format/currency";
	import { formatDate, loadDatePrefs } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import { newId } from "@features/workflows/portfolio/lib/store.svelte";
	import { untrack } from "svelte";
	import { addMonths, overlapping, rowsUntil } from "../lib/plans";
	import { planned, previewChanges, savePlan } from "../lib/store.svelte";
	import { amountColumns, guessDateColumn, readRows, toTable } from "../lib/table";
	import type { Direction, Plan } from "../lib/types";
	import type { Workbook } from "../lib/xlsx";

	const { file, workbook, onClose }: { file: string; workbook: Workbook; onClose: () => void } =
		$props();

	const PREVIEW = 4;
	const today = isoDate();
	const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

	// Only the sheets with a table; one with loose figures has no columns to choose.
	const tables = $derived(
		workbook.sheets.flatMap((sheet) => {
			const table = toTable(sheet.rows);
			return table ? [{ name: sheet.name, table }] : [];
		}),
	);

	let dayFirst = $state(true);
	void loadDatePrefs().then((prefs) => (dayFirst = !prefs.dateFormat.startsWith("MM")));

	let sheet = $state(untrack(() => tables[0]?.name ?? ""));
	let dateColumn = $state("");
	let amountColumn = $state("");
	let name = $state("");
	let direction = $state<Direction>("out");
	let accountId = $state("");
	let payeeId = $state<string | null>(null);
	let categoryId = $state<string | null>(null);
	let approximate = $state(false);
	let post = $state(false);
	/** In months from today; 0 for everything in the file. */
	let months = $state(12);

	const table = $derived(tables.find((t) => t.name === sheet)?.table);
	const date = $derived(table?.columns.find((column) => column.name === dateColumn));
	const amounts = $derived(table ? amountColumns(table, date) : []);
	const amount = $derived(amounts.find((column) => column.name === amountColumn));
	const account = $derived(planned.accounts.find((a) => a.id === accountId));
	const accounts = $derived(planned.accounts.filter((a) => !a.closed));
	const payees = $derived([
		{ id: "payees", name: "Payees", items: planned.payees.map(({ id, name }) => ({ id, name })) },
	]);

	/** The earlier import of this column into this account, which this one then updates. */
	const saved = $derived(
		planned.plans.find(
			(plan) =>
				plan.sheet === sheet && plan.amountColumn === amountColumn && plan.accountId === accountId,
		) ?? null,
	);

	function chooseSheet() {
		dateColumn = (table && guessDateColumn(table)?.name) ?? "";
		amountColumn = "";
	}
	untrack(chooseSheet);

	function fill(plan: Plan) {
		({ name, direction, accountId, payeeId, categoryId, approximate, post } = plan);
		if (table?.columns.some((column) => column.name === plan.dateColumn)) {
			dateColumn = plan.dateColumn;
		}
	}

	function chooseAmount() {
		name = `${sheet} ${amountColumn}`;
		const earlier = planned.plans.filter(
			(plan) => plan.sheet === sheet && plan.amountColumn === amountColumn,
		);
		if (earlier.length === 1) {
			fill(earlier[0]);
		}
	}

	function chooseAccount() {
		if (saved) {
			fill(saved);
			return;
		}
		// A payment leaves a budget account, and brings the balance of a loan's account down. No bank
		// feeds an off-budget account, so nothing else adds the transaction there.
		const tracked = !!account?.offbudget;
		direction = tracked ? "in" : "out";
		post = tracked;
		if (tracked) {
			categoryId = null;
		}
	}

	const read = $derived(
		table && date && amount
			? readRows(table, {
					date: date.index,
					amount: amount.index,
					direction,
					today,
					toMinor: amountToCents,
					date1904: workbook.date1904,
					dayFirst,
				})
			: null,
	);

	const next = $derived.by((): Plan | null => {
		if (!read || !account) {
			return null;
		}
		// Never short of what's already scheduled: importing again shouldn't delete payments.
		const until = months ? addMonths(today, months) : "";
		const kept = saved && until && (saved.until === "" || saved.until > until);
		return {
			id: saved?.id ?? newId(),
			name: name.trim(),
			file,
			sheet,
			dateColumn,
			amountColumn,
			direction,
			accountId,
			payeeId,
			categoryId: account.offbudget ? null : categoryId,
			approximate,
			post,
			until: kept ? saved.until : until,
			rows: read.rows,
			entries: [],
			createdAt: saved?.createdAt ?? Date.now(),
		};
	});
	const changes = $derived(next && previewChanges(next, saved));
	const upcoming = $derived(next ? rowsUntil(next.rows, next.until) : []);
	const clashes = $derived(
		next
			? overlapping(planned.schedules, {
					accountId,
					rows: upcoming,
					own: new Set(saved?.entries.map((entry) => entry.scheduleId)),
				})
			: [],
	);
	const nameTaken = $derived(
		planned.plans.some((plan) => plan.id !== saved?.id && plan.name === name.trim()),
	);
	const changed = $derived(
		!!changes && changes.create.length + changes.update.length + changes.remove.length > 0,
	);

	const summary = $derived(
		[
			changes?.create.length && `${count(changes.create.length, "payment")} to schedule`,
			changes?.update.length && `${count(changes.update.length, "scheduled payment")} to update`,
			changes?.remove.length &&
				`${count(changes.remove.length, "scheduled payment")} to delete, no longer in the file`,
			read?.past && `${count(read.past, "past row")} ignored`,
			read?.empty && `${count(read.empty, "row")} without an amount ignored`,
			read?.undated && `${count(read.undated, "row")} without a readable date ignored`,
			next &&
				next.rows.length > upcoming.length &&
				`${count(next.rows.length - upcoming.length, "later payment")} kept here to schedule when you need them`,
		].filter((line) => typeof line === "string"),
	);
	const progress = $derived(planned.progress);
</script>

<FormDialog
	title="Import from {file}"
	submitLabel={saved ? "Update" : "Import"}
	valid={!!next && !!next.name && !nameTaken && changed}
	onSubmit={async () => {
		if (next) {
			await savePlan($state.snapshot(next));
		}
	}}
	{onClose}
>
	<Field label="Worksheet">
		<select class="abt-input" bind:value={sheet} onchange={chooseSheet}>
			{#each tables as { name } (name)}
				<option>{name}</option>
			{/each}
		</select>
	</Field>
	<Field label="Date column">
		<select class="abt-input" bind:value={dateColumn}>
			<option value="" disabled>Choose a column</option>
			{#each table?.columns ?? [] as column (column.index)}
				<option>{column.name}</option>
			{/each}
		</select>
	</Field>
	<Field label="Amount column">
		<select class="abt-input" bind:value={amountColumn} onchange={chooseAmount}>
			<option value="" disabled>Choose a column</option>
			{#each amounts as column (column.index)}
				<option>{column.name}</option>
			{/each}
		</select>
	</Field>
	<Field label="Account">
		<select class="abt-input" bind:value={accountId} onchange={chooseAccount}>
			<option value="" disabled>Choose an account</option>
			{#each accounts as { id, name } (id)}
				<option value={id}>{name}</option>
			{/each}
		</select>
	</Field>

	{#if amount && account}
		<Field label="The amounts are">
			<select class="abt-input" bind:value={direction}>
				<option value="out">Money out of {account.name}</option>
				<option value="in">Money into {account.name}</option>
				<option value="file">As signed in the file</option>
			</select>
		</Field>
		<Field
			label="Match transactions on"
			hint={approximate ? "Within 7.5% of the amount." : "To the cent."}
		>
			<select class="abt-input" bind:value={approximate}>
				<option value={false}>The exact amount</option>
				<option value={true}>More or less the amount</option>
			</select>
		</Field>
		<div class="group">
			<span class="label">Category</span>
			<CategoryPicker
				groups={planned.groups}
				value={account.offbudget ? null : categoryId}
				label="Category"
				placeholder={account.offbudget ? "Off budget, so none" : "None"}
				disabled={account.offbudget}
				clearLabel="None"
				onPick={(id) => (categoryId = id)}
			/>
		</div>
		<div class="group">
			<span class="label">Payee (optional)</span>
			<Picker
				sections={payees}
				value={payeeId}
				label="Payee"
				placeholder="Any payee"
				clearLabel="Any payee"
				searchLabel="Search payees"
				noun="payees"
				onPick={(id) => (payeeId = id)}
			/>
		</div>
		<Field label="Name" error={nameTaken ? "Another import has this name." : null}>
			<input class="abt-input" bind:value={name} />
		</Field>
		<Field label="Schedule">
			<select class="abt-input" bind:value={months}>
				<option value={6}>The next 6 months</option>
				<option value={12}>The next 12 months</option>
				<option value={24}>The next 2 years</option>
				<option value={0}>Everything in the file</option>
			</select>
		</Field>
		<label class="check">
			<input type="checkbox" bind:checked={post} />
			Add the transaction automatically on its date
		</label>

		<div class="preview" aria-live="polite">
			{#if saved}
				<p>This updates <strong>{saved.name}</strong>, which you imported before.</p>
			{/if}
			{#if !changed}
				<p>
					{read?.rows.length
						? "Everything here is already scheduled."
						: "There's nothing to import."}
				</p>
			{/if}
			<ul>
				{#each summary as line (line)}
					<li>{line}</li>
				{/each}
			</ul>
			{#if upcoming.length}
				<table>
					<tbody>
						{#each upcoming.slice(0, PREVIEW) as row, i (i)}
							<tr>
								<td>{formatDate(row.date)}</td>
								<td class="abt-num">{approximate ? "~" : ""}{fmtMoney(row.amount)}</td>
							</tr>
						{/each}
						{#if upcoming.length > PREVIEW}
							<tr class="quiet"><td colspan="2">And {upcoming.length - PREVIEW} more</td></tr>
						{/if}
					</tbody>
				</table>
			{/if}
			{#if clashes.length}
				<p class="warning">
					{clashes
						.slice(0, 3)
						.map((schedule) => schedule.name || "An unnamed schedule")
						.join(", ")}{clashes.length > 3 ? ` and ${clashes.length - 3} more` : ""}
					in Actual {clashes.length === 1 ? "expects" : "expect"} similar payments in this account. Delete
					or complete {clashes.length === 1 ? "it" : "them"} in Schedules, or payments may be expected
					{post ? "or added " : ""}twice.
				</p>
			{/if}
			{#if progress}
				<p role="status">{progress.done} of {progress.total} done…</p>
			{/if}
		</div>
	{/if}
</FormDialog>

<style>
	.group {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
		min-width: 0;
	}
	.label {
		font-size: var(--abt-text-sm);
		font-weight: 500;
		color: var(--abt-muted);
	}
	.check {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: var(--abt-space-3);
	}
	input[type="checkbox"] {
		margin: 0;
		accent-color: var(--abt-accent);
	}
	.preview {
		grid-column: 1 / -1;
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-3);
		padding-top: var(--abt-space-4);
		border-top: 1px solid var(--abt-line);
	}
	ul {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
		margin: 0;
		padding-left: var(--abt-space-5);
		line-height: 1.5;
	}
	table {
		align-self: flex-start;
		border-collapse: collapse;
	}
	td {
		padding: var(--abt-space-1) var(--abt-space-6) var(--abt-space-1) 0;
	}
	td.abt-num {
		text-align: right;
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
