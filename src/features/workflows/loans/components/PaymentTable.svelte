<script lang="ts">
	import Table, { type Column } from "@features/workflows/portfolio/components/Table.svelte";
	import { fmtMoney } from "@lib/format/currency";
	import { formatDate } from "@lib/format/date-format.svelte";
	import { byYear, type Line } from "../lib/repay";

	/** Payments by year, each opening to its own payments. */
	const {
		lines,
		label,
		early = [],
	}: {
		lines: Line[];
		label: string;
		/** Repaid on top of that day's payment. */
		early?: { date: string; amount: number }[];
	} = $props();

	const columns: Column<string>[] = [
		{ key: "when", label: "Year" },
		{ key: "payment", label: "Paid", num: true },
		{ key: "capital", label: "Capital", num: true },
		{ key: "interest", label: "Interest", num: true },
		{ key: "balance", label: "Capital left", num: true },
	];
	const years = $derived(byYear(lines));
	const earlyIn = (year: string) =>
		early.reduce((sum, { date, amount }) => sum + (date.startsWith(year) ? amount : 0), 0);
	let open = $state<string[]>([]);
	const toggle = (year: string) =>
		(open = open.includes(year) ? open.filter((other) => other !== year) : [...open, year]);
</script>

{#snippet amounts(row: { interest: number; capital: number; balance: number })}
	{#each [row.interest + row.capital, row.capital, row.interest, row.balance] as amount, i (i)}
		<td class="num"><span class="abt-privacy-number">{fmtMoney(amount)}</span></td>
	{/each}
{/snippet}

<Table {columns} {label}>
	{#each years as year (year.year)}
		{@const isOpen = open.includes(year.year)}
		<tr class="opens" onclick={() => toggle(year.year)}>
			<td>
				<button type="button" class="name" aria-expanded={isOpen}>{year.year}</button>
				<span class="count"
					>{year.count}
					{year.count === 1 ? "payment" : "payments"}{#if earlyIn(year.year)}, and
						<span class="abt-privacy-number">{fmtMoney(earlyIn(year.year))}</span> early{/if}</span
				>
			</td>
			{@render amounts(year)}
		</tr>
		{#if isOpen}
			{#each lines.filter((line) => line.date.startsWith(year.year)) as line, i (i)}
				<tr class="month">
					<td>{formatDate(line.date)}</td>
					{@render amounts(line)}
				</tr>
				{#each early.filter(({ date }) => date === line.date) as { amount }, i (i)}
					<tr class="month">
						<td>Repaid early</td>
						<td class="num"><span class="abt-privacy-number">{fmtMoney(amount)}</span></td>
						<td class="num"><span class="abt-privacy-number">{fmtMoney(amount)}</span></td>
						<td></td>
						<td></td>
					</tr>
				{/each}
			{/each}
		{/if}
	{/each}
</Table>

<style>
	.count {
		margin-left: var(--abt-space-3);
		font-size: var(--abt-text-sm);
		color: var(--abt-muted);
	}
	.month {
		background: var(--abt-ink-1);
	}
	.month td:first-child {
		padding-left: var(--abt-space-6);
	}
</style>
