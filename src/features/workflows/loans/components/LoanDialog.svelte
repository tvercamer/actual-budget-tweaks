<script lang="ts">
	import Affix from "@lib/components/Affix.svelte";
	import { fmtMoney, formatMoneyInput, parseMoney } from "@lib/format/currency";
	import { formatDate } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import { readAmount } from "@features/workflows/enhanced-schedules/lib/table";
	import { untrack } from "svelte";
	import { FEES } from "../lib/labels";
	import { linesOf, splitAt } from "../lib/repay";
	import { change } from "../lib/store.svelte";
	import type { Loan } from "../lib/types";

	const { loan, onClose }: { loan: Loan; onClose: () => void } = $props();

	let name = $state(untrack(() => loan.name));
	let fee = $state(untrack(() => loan.fee));
	let borrowedText = $state(
		untrack(() => (loan.borrowed === null ? "" : formatMoneyInput(loan.borrowed))),
	);
	const borrowed = $derived(borrowedText.trim() ? parseMoney(borrowedText) : null);
	const problem = $derived(
		borrowedText.trim() && (borrowed === null || borrowed < loan.opening)
			? "That's less than what was owed when the table starts."
			: null,
	);

	// Only asked when the schedule doesn't say which part of a payment is interest.
	let rateText = $state(
		untrack(() => (loan.rate === null ? "" : String(Number((loan.rate * 100).toFixed(4))))),
	);
	const typed = $derived(readAmount(rateText));
	const rate = $derived(typed !== null && typed >= 0 && typed < 100 ? typed / 100 : null);
	const today = isoDate();
	const split = $derived(rate !== null && loan.partial ? splitAt(rate, loan.partial) : null);
	const left = $derived.by(() => {
		const lines = linesOf(split?.reduce((sum, { capital }) => sum + capital, 0) ?? 0, split ?? []);
		return lines.filter(({ date }) => date > today);
	});
	const owed = $derived(left.length ? left[0].balance + left[0].capital : 0);
</script>

<FormDialog
	title="{loan.payments.length ? 'Edit' : 'Set up'} {loan.name}"
	valid={!!name.trim() && !problem && (!loan.partial || rate !== null)}
	onSubmit={() =>
		change(loan, { name: name.trim(), fee, borrowed, rate: loan.partial ? rate : loan.rate })}
	{onClose}
>
	<Field label="Name">
		<input class="abt-input" bind:value={name} />
	</Field>
	{#if loan.partial}
		<Field
			label="Yearly rate in %"
			error={rateText.trim() && rate === null ? "Type a rate such as 1.95." : null}
			hint="Your schedule only has {loan.partial.role === 'total'
				? 'what you pay'
				: 'the capital'}. The rate tells how much is interest."
		>
			<input class="abt-input" inputmode="decimal" autocomplete="off" bind:value={rateText} />
		</Field>
		{#if split}
			<p>
				At that rate you still owe <strong class="abt-privacy-number">{fmtMoney(owed)}</strong>,
				with
				<strong class="abt-privacy-number"
					>{fmtMoney(left.reduce((sum, line) => sum + line.interest, 0))}</strong
				> of interest to come. If your bank says otherwise, check the rate.
			</p>
		{/if}
	{/if}
	<Field
		label="Amount borrowed"
		error={problem}
		hint={loan.payments.length
			? `The payments here start on ${formatDate(loan.payments[0].date)}. Fill in what you first borrowed.`
			: "What you first borrowed, if you want to see how much is repaid."}
	>
		<Affix money invalid={!!problem}>
			<input
				class="abt-input--num abt-privacy-number"
				inputmode="decimal"
				bind:value={borrowedText}
			/>
		</Affix>
	</Field>
	<Field
		label="Fee for repaying early"
		hint="The most the law allows. Your contract can say less, or nothing."
		wide
	>
		<select class="abt-input" bind:value={fee}>
			{#each FEES as { value, label } (value)}
				<option {value}>{label}</option>
			{/each}
		</select>
	</Field>
	<p>
		To change the payments, for example after repaying early, import the new table from your bank
		{#if loan.scheduled}in Enhanced Schedules. This report follows it.{:else}here. It updates this
			loan if its worksheet is still named {loan.sheet}.{/if}
	</p>
</FormDialog>
