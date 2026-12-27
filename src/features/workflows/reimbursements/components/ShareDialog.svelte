<script lang="ts">
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import Picker from "@lib/components/Picker.svelte";
	import { fmtMoney, formatMoneyInput, parseMoney } from "@lib/format/currency";
	import { formatDate, formatDayMonth } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import { Plus, Trash2 } from "@lucide/svelte";
	import { splitEqually } from "../lib/settle";
	import { addClaims, readExpenses, reimbursements, type Expense } from "../lib/store.svelte";
	import PayeeList from "./PayeeList.svelte";

	/** Records who owes what of an expense: the given one, or one to choose. */
	const { expense: given, onClose }: { expense?: Expense; onClose: () => void } = $props();

	// svelte-ignore state_referenced_locally
	let expense = $state.raw<Expense | null>(given ?? null);
	let expenses = $state.raw<Expense[]>([]);
	// svelte-ignore state_referenced_locally
	let description = $state(given?.name ?? "");
	let date = $state(isoDate());
	let paid = $state("");
	const listId = `abt-rb-${Math.random().toString(36).slice(2, 8)}`;

	// svelte-ignore state_referenced_locally
	if (!given) {
		void readExpenses().then((found) => (expenses = found));
	}

	type Mode = "shared" | "all" | "own";
	const MODES: [Mode, string][] = [
		["shared", "Split with me"],
		["all", "They pay it all"],
		["own", "Set amounts"],
	];
	let mode = $state<Mode>("shared");
	const shares = $state([{ name: "", amount: "" }]);

	/** What others already owe for this expense. */
	const before = $derived(
		expense
			? reimbursements.current.claims.filter(({ claim }) => claim.transactionId === expense?.id)
			: [],
	);
	const total = $derived(expense ? expense.amount : (parseMoney(paid) ?? 0));
	const left = $derived(
		Math.max(0, total - before.reduce((sum, { claim }) => sum + claim.amount, 0)),
	);
	const amounts = $derived(
		mode === "own"
			? shares.map(({ amount }) => parseMoney(amount) ?? 0)
			: splitEqually(left, shares.length, mode === "shared"),
	);
	const mine = $derived(left - amounts.reduce((sum, amount) => sum + amount, 0));
	const names = $derived(shares.map(({ name }) => name.trim().toLowerCase()));
	const twice = $derived(names.some((name, i) => name && names.indexOf(name) !== i));
	const valid = $derived(
		names.every(Boolean) &&
			!twice &&
			amounts.every((amount) => amount > 0) &&
			(!!expense || (!!description.trim() && !!date)),
	);

	const sections = $derived([
		{
			id: "expenses",
			items: expenses.map((e) => ({
				id: e.id,
				name: `${e.name}, ${formatDayMonth(e.date)}, ${fmtMoney(e.amount)}`,
			})),
		},
	]);

	function choose(id: string | null) {
		const next = expenses.find((e) => e.id === id) ?? null;
		// A description typed by hand is kept.
		if (!description.trim() || description === expense?.name) {
			description = next?.name ?? "";
		}
		expense = next;
	}

	/** Typing an amount starts from the ones shown. */
	function setAmount(index: number, text: string) {
		if (mode !== "own") {
			shares.forEach((share, i) => (share.amount = formatMoneyInput(amounts[i])));
			mode = "own";
		}
		shares[index].amount = text;
	}

	function setMode(next: Mode) {
		if (next === "own" && mode !== "own") {
			shares.forEach((share, i) => (share.amount = formatMoneyInput(amounts[i])));
		}
		mode = next;
	}

	const submit = () =>
		addClaims(
			{
				description: description.trim() || expense?.name || "",
				date: expense?.date ?? date,
				transactionId: expense?.id ?? null,
			},
			shares.map(({ name }, i) => ({ name, amount: amounts[i] })),
		);
</script>

<FormDialog title="Ask for a reimbursement" {valid} onSubmit={submit} {onClose}>
	{#if given}
		<p>
			{given.name}, {formatDate(given.date)}:
			<strong class="abt-privacy-number">{fmtMoney(given.amount)}</strong>
		</p>
	{:else}
		<div class="group wide">
			<span class="label">Expense</span>
			<Picker
				{sections}
				value={expense?.id ?? null}
				label="Expense"
				placeholder="Not in the budget"
				clearLabel="Not in the budget"
				searchLabel="Search expenses"
				noun="expenses"
				onPick={choose}
			/>
		</div>
	{/if}
	<Field label="What it was for" wide>
		<input class="abt-input" bind:value={description} placeholder="Dinner" />
	</Field>
	{#if !expense}
		<Field label="Paid on">
			<input class="abt-input" type="date" bind:value={date} />
		</Field>
		<Field label="You paid">
			<input class="abt-input abt-input--num" inputmode="decimal" bind:value={paid} />
		</Field>
	{/if}

	{#if before.length}
		<p class="muted">
			Already asked:
			{#each before as { claim, personName }, i (claim.id)}{i ? ", " : ""}{personName}
				<span class="abt-privacy-number">{fmtMoney(claim.amount)}</span>{/each}
		</p>
	{/if}

	<fieldset class="group wide">
		<legend class="label">Who owes you</legend>
		<div class="abt-seg abt-seg--sm modes" role="group" aria-label="How to split it">
			{#each MODES as [value, label] (value)}
				<button type="button" aria-pressed={mode === value} onclick={() => setMode(value)}
					>{label}</button
				>
			{/each}
		</div>
		{#each shares as share, i (share)}
			<div class="share">
				<input
					class="abt-input"
					list={listId}
					bind:value={share.name}
					aria-label="Person {i + 1}"
					placeholder="Friend or employer"
				/>
				<input
					class="abt-input abt-input--num"
					inputmode="decimal"
					value={mode === "own" ? share.amount : amounts[i] ? formatMoneyInput(amounts[i]) : ""}
					oninput={(e) => setAmount(i, e.currentTarget.value)}
					aria-label="Amount for person {i + 1}"
				/>
				<button
					type="button"
					class="abt-btn abt-btn--icon abt-btn--ghost"
					aria-label="Remove person {i + 1}"
					title="Remove"
					disabled={shares.length === 1}
					onclick={() => shares.splice(i, 1)}><Trash2 size={14} /></button
				>
			</div>
		{/each}
		<PayeeList id={listId} />
		<div class="abt-repel foot">
			<button
				type="button"
				class="abt-btn abt-btn--sm"
				onclick={() => shares.push({ name: "", amount: "" })}><Plus size={14} />Add person</button
			>
			{#if total && mine >= 0}
				<span class="muted"
					>Your share: <span class="abt-privacy-number">{fmtMoney(mine)}</span></span
				>
			{:else if total}
				<span class="over"
					><span class="abt-privacy-number">{fmtMoney(-mine)}</span> more than you paid</span
				>
			{/if}
		</div>
	</fieldset>
	{#if twice}
		<p class="over" role="alert">Someone is in the list twice.</p>
	{/if}
	<p class="muted">
		Use the name their payments come in under. Someone new is added to your payees. It closes by
		itself when they pay.
	</p>
</FormDialog>

<style>
	.group {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-3);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.wide {
		grid-column: 1 / -1;
	}
	.label {
		padding: 0;
		font-size: var(--abt-text-sm);
		font-weight: 500;
		color: var(--abt-muted);
	}
	legend.label {
		padding-bottom: var(--abt-space-2);
	}
	.modes {
		align-self: flex-start;
	}
	.share {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 104px auto;
		gap: var(--abt-space-3);
	}
	.foot {
		font-size: var(--abt-text-md);
	}
	.muted {
		color: var(--abt-muted);
	}
	.over {
		color: var(--color-errorText);
	}
</style>
