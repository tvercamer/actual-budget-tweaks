<script lang="ts">
	import { reloadOnOutsideChange } from "@features/core/overlay-page";
	import { monthName } from "@features/workflows/loan-payoff/format";
	import { matchesPage, Page } from "@lib/actual/pages";
	import { fmtMoney } from "@lib/format/currency";
	import { isoDate } from "@lib/format/months";
	import { createLogger } from "@lib/logger";
	import { X } from "@lucide/svelte";
	import { onMount } from "svelte";
	import { timeTo } from "./lib/labels";
	import { savedPlan, statusOf } from "./lib/repay";
	import { load, loans, reset } from "./lib/store.svelte";

	const log = createLogger("loans");

	/** The loans in short, on a dashboard; it opens the whole report. */
	const {
		dashboard,
		onOpen,
		onRemove,
	}: {
		/** Whether the dashboard is being arranged, when a click is a drag. */
		dashboard: { editing: boolean };
		onOpen: () => void;
		onRemove: () => Promise<void>;
	} = $props();

	const today = isoDate();
	const rows = $derived(
		loans.all.flatMap((loan) => {
			const status = statusOf(loan, today);
			const end = status.left.at(-1)?.date;
			const borrowed = loan.borrowed ?? loan.opening;
			return end
				? [
						{
							loan,
							status,
							end,
							sooner: savedPlan(loan, status)?.end,
							share: borrowed ? status.capitalPaid / borrowed : 0,
						},
					]
				: [];
		}),
	);
	const total = (key: "owed" | "interestLeft") =>
		rows.reduce((sum, { status }) => sum + status[key], 0);

	onMount(() => {
		// The report itself may be open over this one, with the same loans.
		if (!matchesPage(Page.Loans)) {
			reset();
		}
		void load();
		return reloadOnOutsideChange(() => void load());
	});
</script>

<div class="widget" class:is-editing={dashboard.editing}>
	<button type="button" class="open" disabled={dashboard.editing} onclick={onOpen}>
		<span class="head">
			<span class="title">Loans</span>
			{#if rows.length}
				<span class="figure abt-privacy-number">{fmtMoney(total("owed"))}</span>
			{/if}
		</span>
		{#if loans.status === "loading"}
			<span class="quiet">Loading…</span>
		{:else if loans.status === "failed"}
			<span class="quiet">Couldn't read the loans from this budget.</span>
		{:else if rows.length}
			<span class="head quiet">
				<span>Capital left</span>
				<span
					><span class="abt-privacy-number">{fmtMoney(total("interestLeft"))}</span> interest to come</span
				>
			</span>
			<span class="list">
				{#each rows as { loan, status, end, sooner, share } (loan.id)}
					<span class="loan">
						<span class="head">
							<span class="name">{loan.name}</span>
							<span class="abt-privacy-number">{fmtMoney(status.owed)}</span>
						</span>
						{#if status.capitalPaid > 0}
							<span class="bar" aria-hidden="true"
								><span style:width="{Math.min(1, share) * 100}%"></span></span
							>
						{/if}
						<span class="quiet">
							{timeTo(today, sooner ?? end)} left, until {monthName((sooner ?? end).slice(0, 7))}
							{#if sooner && sooner !== end}
								instead of {monthName(end.slice(0, 7))}
							{/if}
						</span>
					</span>
				{/each}
				{#if loans.unsplit.length}
					<span class="quiet"
						>{loans.unsplit.map(({ name }) => name).join(", ")}: open this to fill in the rate.</span
					>
				{/if}
			</span>
		{:else}
			<span class="quiet">
				{loans.unsplit.length
					? "One of your schedules needs its rate first. Open this to fill it in."
					: "No loans in your schedules yet. Open this to add one."}
			</span>
		{/if}
	</button>
	{#if dashboard.editing}
		<button
			type="button"
			class="remove abt-btn abt-btn--icon abt-btn--ghost non-draggable-area"
			aria-label="Remove the loans widget"
			onclick={() => onRemove().catch((err) => log.error("couldn't remove the widget", err))}
			><X size={15} /></button
		>
	{/if}
</div>

<style>
	/* Over the Text widget it lives in, filling its grid cell. */
	.widget {
		position: absolute;
		inset: 0;
		overflow: hidden;
		border-radius: var(--abt-radius);
		background: var(--color-tableBackground);
		color: var(--color-pageText);
	}
	.is-editing {
		filter: grayscale(1);
	}
	.open {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--abt-space-2);
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		padding: var(--abt-space-5);
		overflow-y: auto;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-size: var(--abt-text-md);
		text-align: left;
		cursor: pointer;
	}
	/* The drag has to reach the grid under it. */
	.is-editing .open {
		cursor: move;
		pointer-events: none;
	}
	.open:focus-visible {
		outline: 2px solid var(--abt-accent);
		outline-offset: -2px;
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--abt-space-3);
	}
	.title {
		font-size: var(--abt-text-lg);
		font-weight: 500;
	}
	.figure {
		font-size: var(--abt-text-xl);
		font-weight: 600;
	}
	.quiet {
		font-size: var(--abt-text-base);
		color: var(--abt-muted);
	}
	.list {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-4);
		margin-top: var(--abt-space-3);
	}
	.loan {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
	}
	.name {
		overflow: hidden;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.bar {
		height: 6px;
		overflow: hidden;
		border-radius: var(--abt-radius-pill);
		background: var(--abt-data-2);
	}
	.bar span {
		display: block;
		height: 100%;
		background: var(--abt-data);
	}
	.remove {
		position: absolute;
		top: var(--abt-space-2);
		right: var(--abt-space-2);
	}
</style>
