<script lang="ts">
	import { fmtMoney } from "@lib/format/currency";
	import { formatDate } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import { EyeOff, Pencil, Trash2 } from "@lucide/svelte";
	import { fmtRate, timeTo } from "../lib/labels";
	import { byYear, linesOf, statusOf, type Planned } from "../lib/repay";
	import type { Loan } from "../lib/types";
	import EarlyRepayment from "./EarlyRepayment.svelte";
	import PaymentTable from "./PaymentTable.svelte";
	import YearChart from "./YearChart.svelte";

	const {
		loan,
		onEdit,
		onRemove,
	}: {
		loan: Loan;
		onEdit: () => void;
		/** Hides a loan that's in Enhanced Schedules, and deletes another. */
		onRemove: () => void;
	} = $props();

	const today = isoDate();
	const status = $derived(statusOf(loan, today));
	const next = $derived(status.left[0]);
	const end = $derived(status.left.at(-1)?.date);
	const toPay = $derived(status.owed - status.remainder + status.interestLeft);
	const started = $derived(loan.borrowed ?? loan.opening);
	const share = $derived(started ? status.capitalPaid / started : 0);
	const percent = (part: number, whole: number) =>
		whole ? `${Math.round((part / whole) * 100)}%` : "0%";

	/** The plan of the early repayment that's being tried. */
	let tried = $state.raw<Planned | null>(null);
	let view = $state<"new" | "current" | "past">("new");
	const shown = $derived(view === "new" && !tried ? "current" : view);
	const lines = $derived(
		shown === "new" ? tried!.lines : shown === "past" ? status.past : status.left,
	);
	const LABELS = { new: "New plan", current: "Current plan", past: "Already paid" };
	const views = $derived([
		...(tried ? (["new"] as const) : []),
		"current" as const,
		...(status.past.length ? (["past"] as const) : []),
	]);
</script>

{#snippet money(amount: number)}<span class="abt-privacy-number">{fmtMoney(amount)}</span>{/snippet}

<section class="loan" aria-label={loan.name}>
	<div class="abt-repel">
		<h3>{loan.name}</h3>
		<div class="abt-cluster">
			<button type="button" class="abt-btn abt-btn--sm" onclick={onEdit}
				><Pencil size={13} />Edit</button
			>
			<button type="button" class="abt-btn abt-btn--sm" onclick={onRemove}>
				{#if loan.scheduled}<EyeOff size={13} />Hide{:else}<Trash2 size={13} />Delete{/if}
			</button>
		</div>
	</div>

	{#if loan.scheduled}
		<p class="quiet">
			From your schedules, so a new table you import there is followed here.
			{#if !status.past.length}
				They start on {formatDate(loan.payments[0].date)}. To see what you paid before, import the
				Excel file here as well.
			{/if}
		</p>
	{/if}
	{#if status.remainder > 0}
		<p class="warning">
			This table ends with {@render money(status.remainder)} of capital still owed. If that isn't what
			you agreed, part of the table is missing: import it again.
		</p>
	{/if}

	{#if next && end}
		<dl class="tiles">
			<div class="abt-card">
				<dt>Capital left</dt>
				<dd>{@render money(status.owed)}</dd>
				<dd class="note">at {fmtRate(status.rate)} a year</dd>
			</div>
			<div class="abt-card">
				<dt>Interest to come</dt>
				<dd>{@render money(status.interestLeft)}</dd>
				<dd class="note">if you don't repay early</dd>
			</div>
			<div class="abt-card">
				<dt>Time left</dt>
				<dd>{timeTo(today, end)}</dd>
				<dd class="note">{status.left.length} payments, until {formatDate(end)}</dd>
			</div>
			<div class="abt-card">
				<dt>Next payment</dt>
				<dd>{@render money(next.interest + next.capital)}</dd>
				<dd class="note">
					{formatDate(next.date)}: {@render money(next.capital)} capital, {@render money(
						next.interest,
					)} interest
				</dd>
			</div>
		</dl>

		<div class="abt-card parts">
			<h4>Still to pay: {@render money(toPay)}</h4>
			<div class="split" aria-hidden="true">
				<span style:flex-grow={status.owed - status.remainder}></span>
				<span class="is-interest" style:flex-grow={status.interestLeft}></span>
			</div>
			<p class="abt-repel">
				<span
					><strong>{percent(status.owed - status.remainder, toPay)}</strong> capital ({@render money(
						status.owed - status.remainder,
					)})</span
				>
				<span
					><strong>{percent(status.interestLeft, toPay)}</strong> interest ({@render money(
						status.interestLeft,
					)})</span
				>
			</p>
			{#if status.capitalPaid > 0}
				<h4 class="so-far">
					Repaid so far: {@render money(status.capitalPaid)} of {@render money(started)}
				</h4>
				<div class="split" aria-hidden="true">
					<span style:flex-grow={share}></span>
					<span class="is-rest" style:flex-grow={1 - share}></span>
				</div>
				<p>
					<strong>{percent(status.capitalPaid, started)}</strong> of the loan.
					{#if status.past.length}
						You've also paid {@render money(status.interestPaid)} of interest since
						{formatDate(status.past[0].date)}.
					{/if}
				</p>
			{/if}
		</div>

		<div class="abt-card parts">
			<h4>Capital and interest per year</h4>
			<YearChart years={byYear(linesOf(loan.opening, loan.payments))} now={today.slice(0, 4)} />
		</div>

		{#if next.balance > 0}
			<EarlyRepayment
				{loan}
				{status}
				onTry={(plan) => {
					tried = plan;
					if (plan) {
						view = "new";
					}
				}}
			/>
		{/if}
	{:else}
		<p>
			Every payment in this table is in the past{status.remainder > 0 ? "." : ": it's paid off."}
		</p>
	{/if}

	<div class="abt-repel plan">
		<h4>Payments</h4>
		{#if views.length > 1}
			<div class="abt-seg abt-seg--sm" role="group" aria-label="Payments to show">
				{#each views as option (option)}
					<button type="button" aria-pressed={shown === option} onclick={() => (view = option)}
						>{LABELS[option]}</button
					>
				{/each}
			</div>
		{/if}
	</div>
	<PaymentTable {lines} label={LABELS[shown]} early={shown === "new" ? tried?.early : undefined} />
</section>

<style>
	.loan {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-5);
	}
	h3,
	h4,
	p,
	dl,
	dd {
		margin: 0;
	}
	h3 {
		font-size: var(--abt-text-xl);
		font-weight: 600;
	}
	h4 {
		font-size: var(--abt-text-lg);
		font-weight: 600;
	}
	p {
		line-height: 1.5;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
		gap: var(--abt-space-4);
	}
	dt,
	.note {
		font-size: var(--abt-text-base);
		color: var(--abt-muted);
	}
	dd:not(.note) {
		margin: var(--abt-space-2) 0;
		font-size: 20px; /* raw: a headline figure, above the text scale */
		font-weight: 600;
	}
	.note {
		line-height: 1.4;
	}
	.parts {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-3);
		font-size: var(--abt-text-md);
	}
	.parts p {
		flex-wrap: wrap;
		color: var(--abt-muted);
	}
	strong {
		color: var(--abt-ink);
		font-weight: 600;
	}
	.quiet {
		color: var(--abt-muted);
	}
	.so-far {
		margin-top: var(--abt-space-4);
	}
	.split {
		display: flex;
		gap: var(--abt-space-1);
		height: 8px;
		overflow: hidden;
		border-radius: var(--abt-radius-pill);
	}
	.split span {
		flex: 0 1 0;
		background: var(--abt-data);
	}
	.split .is-interest {
		background: var(--color-chartQual3);
	}
	.split .is-rest {
		background: var(--abt-data-2);
	}
	.warning {
		padding: var(--abt-space-3) var(--abt-space-4);
		border-radius: var(--abt-radius);
		background: var(--abt-warning-1);
	}
	.plan {
		flex-wrap: wrap;
	}
</style>
