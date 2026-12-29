<script lang="ts">
	import { monthName } from "@features/workflows/loan-payoff/format";
	import PayoffChart from "@features/workflows/loan-payoff/PayoffChart.svelte";
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import Affix from "@lib/components/Affix.svelte";
	import MonthPicker from "@lib/components/MonthPicker.svelte";
	import { fmtMoney, formatMoneyInput, parseMoney } from "@lib/format/currency";
	import { formatDate } from "@lib/format/date-format.svelte";
	import { isoDate, monthKey, parseMonth } from "@lib/format/months";
	import { createLogger } from "@lib/logger";
	import { Plus, X } from "@lucide/svelte";
	import { untrack } from "svelte";
	import { timeTo } from "../lib/labels";
	import {
		crowdedYear,
		dueWith,
		isSmall,
		maximumFee,
		planWith,
		type Line,
		type Planned,
		type Status,
	} from "../lib/repay";
	import { change } from "../lib/store.svelte";
	import type { Extra, Keep, Loan } from "../lib/types";

	const log = createLogger("loans");

	/** Plans repaying part of the loan early, both ways a lender can work it into a new plan. */
	const {
		loan,
		status,
		onTry,
	}: { loan: Loan; status: Status; onTry: (plan: Planned | null) => void } = $props();

	const today = isoDate();
	const left = $derived(status.left);
	const end = $derived(left[left.length - 1].date);
	const firstMonth = $derived(left[0].date.slice(0, 7));
	// All but the last payment, after which there's nothing left to repay.
	const lastMonth = $derived(left.findLast((line) => line.balance > 0)!.date.slice(0, 7));

	/** A repayment as it's typed. */
	interface Row {
		key: number;
		amount: string;
		month: string;
		every: number;
		times: string;
		fee: string;
	}
	let keys = 0;
	const blank = (): Row => ({
		key: keys++,
		amount: "",
		month: firstMonth,
		every: 0,
		times: "",
		fee: "",
	});
	const savedRows = (): Row[] =>
		loan.extras.length
			? loan.extras.map(({ amount, month, every, times, fee }) => ({
					key: keys++,
					amount: formatMoneyInput(amount),
					month,
					every,
					times: times === null ? "" : String(times),
					fee: fee === null ? "" : formatMoneyInput(fee),
				}))
			: [blank()];
	let rows = $state(untrack(savedRows));
	let keep = $state<Keep>(untrack(() => loan.keep));

	const EVERY = [
		{ value: 0, label: "Once" },
		{ value: 12, label: "Every year" },
		{ value: 6, label: "Every 6 months" },
		{ value: 3, label: "Every 3 months" },
		{ value: 1, label: "Every month" },
	];

	const typedMoney = (text: string) => (text.trim() ? parseMoney(text) : null);
	const typedTimes = (text: string) => (/^\s*[1-9]\d{0,3}\s*$/.test(text) ? Number(text) : null);
	const read = $derived(
		rows.map((row) => {
			const amount = typedMoney(row.amount);
			const fee = typedMoney(row.fee);
			const extra: Extra | null =
				amount && amount > 0
					? {
							amount,
							month: row.month,
							every: row.every,
							times: row.every ? typedTimes(row.times) : null,
							fee: fee !== null && fee >= 0 ? fee : null,
						}
					: null;
			const due = extra ? dueWith(left, extra) : [];
			return {
				extra,
				due,
				invalid: !!row.amount.trim() && !extra,
				badTimes: !!row.every && !!row.times.trim() && typedTimes(row.times) === null,
				estimate: due.length
					? maximumFee(loan.fee, {
							left,
							index: due[0],
							amount: Math.min(extra!.amount, left[due[0]].balance),
						})
					: 0,
			};
		}),
	);
	const extras = $derived(read.flatMap(({ extra }) => extra ?? []));

	const plans = $derived.by(() => {
		if (!read.some(({ due }) => due.length)) {
			return null;
		}
		return {
			payment: planWith(left, extras, "payment", loan.fee),
			end: planWith(left, extras, "end", loan.fee),
		};
	});
	$effect(() => onTry(plans && plans[keep]));

	const OPTIONS: { keep: Keep; title: string }[] = [
		{ keep: "payment", title: "Same payments, done sooner" },
		{ keep: "end", title: "Smaller payments" },
	];
	const paid = (line: Line | undefined) => (line ? line.interest + line.capital : 0);
	const sum = (amounts: { amount: number }[]) =>
		amounts.reduce((total, { amount }) => total + amount, 0);
	const early = $derived(plans ? plans[keep].early : []);
	/** The first one already pays off the whole loan. */
	const everything = $derived(early.length > 0 && early[0].amount === left[early[0].index].balance);
	const estimated = $derived(loan.fee !== "none" && extras.some(({ fee }) => fee === null));
	const crowded = $derived(crowdedYear(loan, early));

	const unsaved = $derived(
		JSON.stringify(extras) !== JSON.stringify(loan.extras) ||
			(extras.length > 0 && keep !== loan.keep),
	);
	const valid = $derived(!read.some(({ invalid, badTimes }) => invalid || badTimes));
	let busy = $state(false);
	let failed = $state(false);
	async function save() {
		busy = true;
		failed = false;
		try {
			await change(loan, { extras: $state.snapshot(extras), keep });
		} catch (err) {
			log.error("failed to save", err);
			failed = true;
		} finally {
			busy = false;
		}
	}
	function undo() {
		rows = savedRows();
		keep = loan.keep;
	}
	function removeRow(key: number) {
		rows = rows.filter((row) => row.key !== key);
		if (!rows.length) {
			rows = [blank()];
		}
	}

	/** What's owed at the end of each month, from today's on. */
	const points = (lines: Line[]) => {
		const byMonth = new Map([[today.slice(0, 7), status.owed]]);
		for (const line of lines) {
			byMonth.set(line.date.slice(0, 7), line.balance);
		}
		return [...byMonth].map(([key, balance]) => ({ month: key, balance }));
	};
	const chart = $derived(
		plans
			? [
					{ label: "Current plan", points: points(left) },
					{ label: "New plan", points: points(plans[keep].lines) },
				]
			: [],
	);
</script>

{#snippet money(amount: number)}<span class="abt-privacy-number">{fmtMoney(amount)}</span>{/snippet}

<section class="abt-card early" aria-label="Repay early">
	<div>
		<h4>Repay some of it early</h4>
		<p class="quiet">
			Add one or more repayments to see the new plan. Your payments and schedules don't change.
		</p>
	</div>

	{#each rows as row, i (row.key)}
		{@const { extra, due, invalid, badTimes, estimate } = read[i]}
		{@const picked = parseMonth(row.month)}
		<div class="row" role="group" aria-label="Early repayment {i + 1}">
			<div class="fields">
				<Field label="Amount to repay" error={invalid ? "Type an amount above zero." : null}>
					<Affix money {invalid}>
						<input
							class="abt-input--num abt-privacy-number"
							inputmode="decimal"
							autocomplete="off"
							placeholder={formatMoneyInput(0)}
							bind:value={row.amount}
						/>
					</Affix>
				</Field>
				<Field label="How often">
					<select class="abt-input" bind:value={row.every}>
						{#each EVERY as { value, label } (value)}
							<option {value}>{label}</option>
						{/each}
					</select>
				</Field>
				<div class="group">
					<span class="label">{row.every ? "Starting with" : "Together with"} the payment of</span>
					<MonthPicker
						variant="field"
						label="Month of early repayment {i + 1}"
						year={picked.year}
						month={picked.month}
						minYear={Number(firstMonth.slice(0, 4))}
						maxYear={Number(lastMonth.slice(0, 4))}
						isDisabled={(y, m) => monthKey(y, m) < firstMonth || monthKey(y, m) > lastMonth}
						onpick={(y, m) => (row.month = monthKey(y, m))}
					/>
				</div>
				{#if row.every}
					<Field
						label="Number of times"
						error={badTimes ? "Type a whole number, or nothing." : null}
						hint={row.times.trim() ? undefined : "Empty goes on until it's paid off."}
					>
						<input
							class="abt-input"
							inputmode="numeric"
							autocomplete="off"
							bind:value={row.times}
						/>
					</Field>
				{/if}
				<Field
					label="Bank's fee{row.every ? ' each time' : ''}"
					hint={row.fee.trim() ? undefined : "Empty uses the most the law allows."}
				>
					<Affix money>
						<input
							class="abt-input--num abt-privacy-number"
							inputmode="decimal"
							autocomplete="off"
							placeholder={formatMoneyInput(estimate)}
							bind:value={row.fee}
						/>
					</Affix>
				</Field>
			</div>
			{#if rows.length > 1 || extra}
				<button
					type="button"
					class="abt-btn abt-btn--icon abt-btn--ghost"
					aria-label="Remove early repayment {i + 1}"
					onclick={() => removeRow(row.key)}><X size={15} /></button
				>
			{/if}
			{#if extra && !due.length}
				<p class="quiet past">
					This is past, so it isn't counted. If you did repay it, import your bank's new table in
					Enhanced Schedules, or here if the loan isn't in Enhanced Schedules.
				</p>
			{/if}
		</div>
	{/each}
	<div class="abt-cluster">
		<button type="button" class="abt-btn" onclick={() => rows.push(blank())}
			><Plus size={14} />Add another</button
		>
		{#if unsaved}
			<button
				type="button"
				class="abt-btn abt-tone-accent"
				disabled={busy || !valid}
				onclick={() => void save()}>{busy ? "Saving…" : "Save these repayments"}</button
			>
			{#if loan.extras.length}
				<button type="button" class="abt-btn" disabled={busy} onclick={undo}>Undo changes</button>
			{/if}
		{:else if loan.extras.length}
			<span class="quiet">Saved in this budget.</span>
		{/if}
	</div>
	{#if failed}
		<p class="problem" role="alert">Couldn't save this to the budget. Try again.</p>
	{/if}

	{#if plans}
		{@const plan = plans[keep]}
		{#if everything}
			<p>
				That pays off the whole loan on {formatDate(early[0].date)}. You pay {@render money(
					early[0].amount + plan.fees,
				)}, of which {@render money(plan.fees)} is the fee, and save {@render money(plan.saved)} of interest.
			</p>
		{:else}
			<div class="options" role="group" aria-label="What changes">
				{#each OPTIONS as option (option.keep)}
					{@const plan = plans[option.keep]}
					{@const net = plan.saved - plan.fees}
					{@const after = plan.early[0].index + 1}
					<button
						type="button"
						class="option"
						aria-pressed={keep === option.keep}
						onclick={() => (keep = option.keep)}
					>
						<span class="title">{option.title}</span>
						{#if option.keep === "payment"}
							<span class="result">
								{plan.end === end ? "Same month" : `${timeTo(plan.end, end)} sooner`}
							</span>
							<span class="quiet">
								Paid off {monthName(plan.end.slice(0, 7))} instead of {monthName(end.slice(0, 7))}
							</span>
						{:else}
							<span class="result">
								{@render money(paid(left[after]) - paid(plan.lines[after]))} less per payment
							</span>
							<span class="quiet">
								{@render money(paid(plan.lines[after]))} instead of {@render money(
									paid(left[after]),
								)}{plan.early.length > 1 ? " after the first, then less after each one" : ""}
							</span>
							<span class="quiet">
								{plan.end === end ? "Still paid" : "Paid"} off {monthName(plan.end.slice(0, 7))}
							</span>
						{/if}
						<span>
							Saves {@render money(plan.saved)} of interest,
							{#if net >= 0}{@render money(net)} after fees{:else}{@render money(-net)} less than the
								fees{/if}
						</span>
					</button>
				{/each}
			</div>
			<p class="quiet">
				{#if early.length === 1}
					You pay {@render money(early[0].amount + plan.fees)} on {formatDate(early[0].date)}, on
					top of that month's payment: {@render money(early[0].amount)} of capital and a fee of
					{@render money(plan.fees)}{estimated ? " at most" : ""}.
				{:else}
					You repay {@render money(sum(early))} early in {early.length} times, from
					{formatDate(early[0].date)} to {formatDate(early[early.length - 1].date)}, and pay
					{@render money(plan.fees)} of fees{estimated ? " at most" : ""}.
				{/if}
				{#if !crowded && early.some(({ amount }) => isSmall(loan, amount))}
					Under 10% of the loan, your contract may allow this only once a year.
				{/if}
				Any tax benefit you'd lose isn't counted.
			</p>
			{#if crowded}
				<p class="warning">
					There's more than one in {crowded}. Under 10% of the loan, your contract may allow only
					one a year, so check it first.
				</p>
			{/if}
		{/if}
		<PayoffChart
			series={chart}
			history={status.past.map((line) => ({
				month: line.date.slice(0, 7),
				balance: line.balance,
			}))}
		/>
	{/if}
</section>

<style>
	.early {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-4);
		font-size: var(--abt-text-md);
	}
	h4,
	p {
		margin: 0;
		line-height: 1.5;
	}
	h4 {
		font-size: var(--abt-text-lg);
		font-weight: 600;
	}
	.fields,
	.options {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
		align-items: start;
		gap: var(--abt-space-4);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--abt-space-3);
		padding-bottom: var(--abt-space-4);
		border-bottom: 1px solid var(--abt-line);
	}
	.row .fields {
		flex: 1;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
		min-width: 0;
	}
	/* Level with the fields, below their labels. */
	.row > button {
		margin-top: calc(var(--abt-text-sm) * 1.5 + var(--abt-space-2));
	}
	.past {
		flex-basis: 100%;
	}
	.problem {
		color: var(--color-errorText);
	}
	.warning {
		padding: var(--abt-space-3) var(--abt-space-4);
		border-radius: var(--abt-radius);
		background: var(--abt-warning-1);
	}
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
	.quiet {
		color: var(--abt-muted);
	}
	.option {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
		padding: var(--abt-space-4);
		border: 1px solid var(--abt-line);
		border-radius: var(--abt-radius);
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		line-height: 1.4;
		cursor: pointer;
	}
	.option:hover {
		background: var(--abt-ink-1);
	}
	.option[aria-pressed="true"] {
		border-color: var(--abt-accent);
		background: var(--abt-accent-1);
	}
	.option:focus-visible {
		outline: 2px solid var(--abt-accent);
		outline-offset: 1px;
	}
	.title {
		font-weight: 600;
	}
	.result {
		font-size: 20px; /* raw: a headline figure, above the text scale */
		font-weight: 600;
	}
</style>
