<script lang="ts">
	import Table, { type Column } from "@features/workflows/portfolio/components/Table.svelte";
	import { fmtMoney } from "@lib/format/currency";
	import { formatDate } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import { fmtRate, timeTo } from "../lib/labels";
	import { savedPlan, statusOf } from "../lib/repay";
	import { loans, show } from "../lib/store.svelte";

	/** Every loan in a row, with what they come to together. */
	const { shown }: { shown: string } = $props();

	const today = isoDate();
	const columns: Column<string>[] = [
		{ key: "name", label: "Loan" },
		{ key: "end", label: "Paid off" },
		{ key: "rate", label: "Rate", num: true },
		{ key: "next", label: "Next payment", num: true },
		{ key: "interest", label: "Interest to come", num: true },
		{ key: "owed", label: "Capital left", num: true },
	];
	const rows = $derived(loans.all.map((loan) => ({ loan, status: statusOf(loan, today) })));
	const payment = ({ left }: { left: { interest: number; capital: number }[] }) =>
		left.length ? left[0].interest + left[0].capital : 0;
	const total = (value: (row: (typeof rows)[number]) => number) =>
		rows.reduce((sum, row) => sum + value(row), 0);
	const end = $derived(
		rows
			.flatMap(({ status }) => status.left.at(-1)?.date ?? [])
			.sort()
			.at(-1),
	);
</script>

{#snippet money(amount: number)}
	<td class="num"><span class="abt-privacy-number">{fmtMoney(amount)}</span></td>
{/snippet}
{#snippet until(date: string | undefined, sooner?: string)}
	<td>
		{#if date}
			{formatDate(date)}
			<span class="sub">in {timeTo(today, date)}</span>
			{#if sooner && sooner !== date}
				<span class="sub">{formatDate(sooner)} with your early repayments</span>
			{/if}
		{:else}
			Yes
		{/if}
	</td>
{/snippet}

<Table {columns} label="Loans">
	{#each rows as { loan, status } (loan.id)}
		<tr class="opens" class:shown={loan.id === shown} onclick={() => show(loan.id)}>
			<td>
				<button type="button" class="name" aria-pressed={loan.id === shown}>{loan.name}</button>
			</td>
			{@render until(status.left.at(-1)?.date, savedPlan(loan, status)?.end)}
			<td class="num">{status.left.length ? fmtRate(status.rate) : ""}</td>
			{@render money(payment(status))}
			{@render money(status.interestLeft)}
			{@render money(status.owed)}
		</tr>
	{/each}
	{#snippet footer()}
		<tr>
			<td>Together</td>
			{@render until(end)}
			<td></td>
			{@render money(total(({ status }) => payment(status)))}
			{@render money(total(({ status }) => status.interestLeft))}
			{@render money(total(({ status }) => status.owed))}
		</tr>
	{/snippet}
</Table>

<style>
	tr.shown,
	tr.shown:hover {
		background: var(--abt-accent-1);
	}
	tr.shown td:first-child {
		box-shadow: inset 2px 0 var(--abt-accent);
	}
</style>
