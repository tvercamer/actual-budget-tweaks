<script lang="ts">
	import { fmtMoney } from "@lib/format/currency";
	import { formatDate } from "@lib/format/date-format.svelte";
	import type { Question } from "../lib/settle";

	/** Asks about a payment that may be a repayment. */
	const {
		question,
		busy,
		onYes,
		onNo,
	}: {
		question: Question;
		busy: boolean;
		onYes: (always: boolean) => void;
		onNo: () => void;
	} = $props();

	let always = $state(false);
	const { payment, claims, reason } = $derived(question);
	const name = $derived(claims[0].personName);
	const owed = $derived(claims.reduce((sum, { remaining }) => sum + remaining, 0));
	const what = $derived(claims.map(({ claim }) => claim.description || "an expense").join(", "));
</script>

<div class="question" role="group" aria-label="Possible repayment from {payment.payeeName}">
	<p>
		<strong class="abt-privacy-number">{fmtMoney(payment.amount)}</strong> came in from
		<strong>{payment.payeeName}</strong> on {formatDate(payment.date)}.
		{#if reason === "more"}
			{payment.payeeName === name ? "They owe" : `${name} owes`} you
			<span class="abt-privacy-number">{fmtMoney(owed)}</span> for {what}. Does this pay it back?
		{:else}
			That's exactly what {name} owes you for {what}. Is it from {name}?
		{/if}
	</p>
	<div class="answers">
		{#if reason === "payee" && payment.payeeId}
			<label>
				<input type="checkbox" bind:checked={always} />
				Always count {payment.payeeName} as {name}
			</label>
		{/if}
		<button type="button" class="abt-btn abt-btn--sm" disabled={busy} onclick={onNo}>No</button>
		<button
			type="button"
			class="abt-btn abt-btn--sm abt-tone-accent"
			disabled={busy}
			onclick={() => onYes(always)}>Yes, close it</button
		>
	</div>
</div>

<style>
	.question {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--abt-space-3) var(--abt-space-5);
		padding: var(--abt-space-4) var(--abt-space-5);
		border-radius: var(--abt-radius);
		background: var(--abt-warning-1);
		font-size: var(--abt-text-base);
	}
	p {
		flex: 1 1 320px;
		margin: 0;
		line-height: 1.5;
	}
	.answers {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abt-space-3);
		margin-left: auto;
	}
	label {
		display: flex;
		align-items: center;
		gap: var(--abt-space-2);
		font-size: var(--abt-text-md);
	}
	input {
		margin: 0;
		accent-color: var(--abt-accent);
	}
</style>
