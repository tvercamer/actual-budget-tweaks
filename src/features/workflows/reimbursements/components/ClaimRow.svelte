<script lang="ts">
	import RowButtons from "@features/workflows/insurance/components/RowButtons.svelte";
	import { fmtMoney } from "@lib/format/currency";
	import { formatDate } from "@lib/format/date-format.svelte";
	import { CircleCheck } from "@lucide/svelte";
	import type { ClaimState } from "../lib/settle";
	import { categoryFor } from "../lib/store.svelte";

	const {
		state: current,
		onSettle,
		onReopen,
		onEdit,
		onDelete,
		onIgnore,
		onCategory,
	}: {
		state: ClaimState;
		onSettle: () => void;
		onReopen: () => void;
		onEdit: () => void;
		onDelete: () => void;
		onIgnore: (paymentId: string) => void;
		onCategory: (paymentId: string, category: string) => void;
	} = $props();

	const { claim, parts, closed, remaining, personName } = $derived(current);
	const what = $derived(claim.description || "Expense");
	const paid = $derived(parts.reduce((sum, { amount }) => sum + amount, 0));
</script>

<li class="claim" class:closed>
	<div class="main">
		<span class="what"
			>{what}{#if closed}<span class="who">{personName}</span>{/if}</span
		>
		<span class="sub">
			{formatDate(claim.date)}{#if closed && paid < claim.amount}. Marked as paid back on {formatDate(
					closed,
				)}{:else if paid && !closed}.
				<span class="abt-privacy-number">{fmtMoney(paid)}</span> of
				<span class="abt-privacy-number">{fmtMoney(claim.amount)}</span> paid back{/if}
		</span>
		{#each parts as { payment, amount } (payment.id)}
			{@const category = categoryFor(payment.id)}
			<span class="part">
				<CircleCheck size={13} />
				<span class="payment">
					<span class="abt-privacy-number">{fmtMoney(amount)}</span> from {payment.payeeName} on
					{formatDate(payment.date)}
				</span>
				<span class="links">
					{#if category}
						<button
							type="button"
							class="link"
							title="Puts this payment where the expense is, so it lowers what you spent there"
							onclick={() => onCategory(payment.id, category.id)}>Put in {category.name}</button
						>
					{/if}
					<button type="button" class="link" onclick={() => onIgnore(payment.id)}
						>Not a repayment</button
					>
				</span>
			</span>
		{/each}
	</div>
	<span class="amount abt-privacy-number">{fmtMoney(closed ? claim.amount : remaining)}</span>
	<div class="buttons">
		{#if !closed}
			<button type="button" class="abt-btn abt-btn--sm" onclick={onSettle}>Paid back</button>
		{:else if claim.settled}
			<button type="button" class="abt-btn abt-btn--sm" onclick={onReopen}>Reopen</button>
		{/if}
		<RowButtons name="{what}, {personName}" {onEdit} {onDelete} />
	</div>
</li>

<style>
	.claim {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		align-items: start;
		gap: var(--abt-space-2) var(--abt-space-4);
		padding: var(--abt-space-3) 0;
		border-top: 1px solid var(--abt-line);
		font-size: var(--abt-text-base);
	}
	.main {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-1);
		min-width: 0;
	}
	.what {
		overflow-wrap: anywhere;
	}
	.who {
		margin-left: var(--abt-space-3);
		color: var(--abt-muted);
	}
	.sub,
	.part {
		font-size: var(--abt-text-md);
		color: var(--abt-muted);
	}
	.part {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abt-space-1) var(--abt-space-3);
	}
	.part > :global(svg) {
		flex: none;
		color: var(--color-budgetNumberPositive);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abt-space-1) var(--abt-space-3);
	}
	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--abt-accent-text);
		font: inherit;
		cursor: pointer;
	}
	.link:hover {
		text-decoration: underline;
	}
	.amount {
		font-variant-numeric: tabular-nums;
		font-weight: 500;
	}
	.closed .amount {
		font-weight: 400;
		color: var(--abt-muted);
	}
	.buttons {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--abt-space-2);
		min-width: 142px;
		margin-block: calc(-1 * var(--abt-space-1));
	}
	/* On a phone, the buttons go below, and a payment's links under it. */
	@media not all and (min-width: 512px) {
		.claim {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.payment {
			flex: 1;
		}
		.links {
			flex-basis: 100%;
			margin-left: calc(13px + var(--abt-space-3));
		}
		.buttons {
			grid-column: 1 / -1;
			margin-block: 0;
		}
	}
</style>
