<script lang="ts">
	import { fmtMoney } from "@lib/format/currency";
	import { formatDate } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import { Trash2 } from "@lucide/svelte";
	import { addMonths, rowsUntil } from "../lib/plans";
	import { openEntries, planned, savePlan } from "../lib/store.svelte";
	import type { Plan } from "../lib/types";

	const { plan, onDelete }: { plan: Plan; onDelete: () => void } = $props();

	const MORE_MONTHS = 12;

	const open = $derived(openEntries(plan));
	const account = $derived(planned.accounts.find((a) => a.id === plan.accountId));
	const category = $derived(
		planned.groups.flatMap((group) => group.categories).find((c) => c.id === plan.categoryId),
	);
	const payee = $derived(planned.payees.find((p) => p.id === plan.payeeId));
	const later = $derived(plan.rows.length - rowsUntil(plan.rows, plan.until).length);
	const about = $derived(plan.approximate ? "~" : "");
	const details = $derived(
		[
			`${plan.amountColumn} in ${plan.sheet}, ${plan.file}`,
			category?.name,
			payee?.name,
			plan.approximate ? "More or less the amount" : "Exact amount",
			plan.post && "Added automatically",
		].filter(Boolean),
	);

	let busy = $state(false);
	let failed = $state(false);
	async function scheduleMore() {
		busy = true;
		failed = false;
		try {
			const today = isoDate();
			const from = plan.until > today ? plan.until : today;
			// From the next payment on, so a gap in the file doesn't make this do nothing.
			const next = plan.rows.find((row) => row.date > from)?.date ?? from;
			const until = addMonths(next > addMonths(from, MORE_MONTHS) ? next : from, MORE_MONTHS);
			await savePlan({ ...$state.snapshot(plan), until });
		} catch {
			failed = true;
		} finally {
			busy = false;
		}
	}
</script>

<section class="abt-card">
	<div class="abt-repel">
		<div>
			<h3>{plan.name}</h3>
			<p class="quiet">{account?.name ?? "Account not found"}</p>
		</div>
		<button
			type="button"
			class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
			aria-label="Remove {plan.name}"
			title="Remove"
			onclick={onDelete}><Trash2 size={14} /></button
		>
	</div>
	{#if open.length}
		<p>
			Next: <strong class="abt-num">{about}{fmtMoney(open[0].amount)}</strong> on {formatDate(
				open[0].date,
			)}
		</p>
	{:else}
		<p>No payments are scheduled.</p>
	{/if}
	<p class="quiet">{details.join(" · ")}</p>
	{#if open.length}
		<details>
			<summary>{open.length} scheduled, until {formatDate(open[open.length - 1].date)}</summary>
			<table>
				<tbody>
					{#each open as entry (entry.scheduleId)}
						<tr>
							<td>{formatDate(entry.date)}</td>
							<td class="abt-num">{about}{fmtMoney(entry.amount)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</details>
	{/if}
	{#if later}
		<div class="abt-cluster">
			<button
				type="button"
				class="abt-btn abt-btn--sm"
				disabled={busy}
				onclick={() => void scheduleMore()}
				>{busy ? "Scheduling…" : `Schedule ${MORE_MONTHS} more months`}</button
			>
			<span class="quiet"
				>{later} later {later === 1 ? "payment isn't" : "payments aren't"} scheduled yet.</span
			>
		</div>
	{/if}
	{#if failed}
		<p class="problem" role="alert">Not everything could be scheduled. Try again to finish it.</p>
	{/if}
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-3);
		font-size: var(--abt-text-md);
	}
	h3,
	p {
		margin: 0;
		line-height: 1.5;
	}
	h3 {
		font-size: var(--abt-text-lg);
		font-weight: 600;
	}
	.quiet {
		font-size: var(--abt-text-base);
		color: var(--abt-muted);
	}
	summary {
		cursor: pointer;
	}
	table {
		margin-top: var(--abt-space-3);
		border-collapse: collapse;
	}
	td {
		padding: var(--abt-space-1) var(--abt-space-6) var(--abt-space-1) 0;
	}
	td.abt-num {
		text-align: right;
	}
	.problem {
		color: var(--color-errorText);
	}
</style>
