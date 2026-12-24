<script lang="ts">
	import { fmtAmount, fmtMoney } from "@lib/format/currency";
	import { numberPrefs } from "@lib/format/number-format.svelte";
	import { createLogger } from "@lib/logger";
	import { Archive, ArchiveRestore, Pencil, Trash2 } from "@lucide/svelte";
	import { cashNow, holdings, totals } from "../lib/calculations";
	import {
		baseCurrency,
		comparable,
		ownerName,
		ownersInView,
		portfolio,
		positions,
		save,
		type ActualAccount,
	} from "../lib/store.svelte";
	import type { PortfolioAccount } from "../lib/types";
	import Result from "./Result.svelte";
	import Table, { type Column } from "./Table.svelte";

	const log = createLogger("portfolio");

	const {
		onEdit,
		onDelete,
	}: {
		onEdit: (a: PortfolioAccount) => void;
		onDelete: (a: PortfolioAccount) => void;
	} = $props();

	type Key = "name" | "positions" | "value" | "result" | "cash" | "actual" | "difference";
	const linked = $derived(portfolio.data.accounts.some((a) => a.actualAccountId));
	/** Shown before any cash is tracked too, so there's a place to start from. */
	const showCash = $derived(linked && comparable());
	const tracked = $derived(showCash && portfolio.data.accounts.some((a) => a.cash));
	const columns = $derived<Column<Key>[]>([
		{ key: "name", label: "Account" },
		{ key: "positions", label: "Assets held", num: true },
		{ key: "value", label: "Value", num: true },
		{ key: "result", label: "Result", num: true },
		...(showCash ? [{ key: "cash" as const, label: "Cash", num: true }] : []),
		...(linked
			? [
					{ key: "actual" as const, label: "Balance in Actual", num: true },
					{ key: "difference" as const, label: "Difference", num: true },
				]
			: []),
	]);
	const base = $derived(baseCurrency());

	const rows = $derived(
		portfolio.data.accounts
			.map((account) => {
				const own = positions().filter((p) => p.accountId === account.id);
				const actual = portfolio.actualAccounts.find((a) => a.id === account.actualAccountId);
				return {
					account,
					shown: holdings(own, portfolio.data.assets, ownersInView()),
					// Actual knows no owners, so its balance is compared with everyone's value.
					everyone: totals(holdings(own, portfolio.data.assets)).value,
					used: portfolio.data.transactions.some((tx) => tx.accountId === account.id),
					actual,
					cash:
						actual && comparable()
							? cashNow(account, portfolio.data.transactions, actual.cashFlow / numberPrefs.scale)
							: null,
				};
			})
			.sort((a, b) => Number(a.account.archived) - Number(b.account.archived)),
	);
	const sums = $derived({
		...totals(rows.flatMap((row) => row.shown)),
		assets: new Set(rows.flatMap((row) => row.shown.map((h) => h.assetId))).size,
		cash: rows.reduce((total, { cash }) => total + (cash ?? 0), 0),
		actual: rows.reduce((total, { actual }) => total + (actual?.balance ?? 0), 0),
		difference: rows.reduce((total, row) => total + (differenceOf(row) ?? 0), 0),
	});
	let failed = $state(false);

	/** The portfolio's value and tracked cash minus the linked balance, where the two can be compared. */
	function differenceOf({
		everyone,
		cash,
		actual,
	}: {
		everyone: number;
		cash: number | null;
		actual?: ActualAccount;
	}): number | null {
		return actual && comparable()
			? everyone + (cash ?? 0) - actual.balance / numberPrefs.scale
			: null;
	}

	async function toggleArchived(account: PortfolioAccount) {
		failed = false;
		try {
			await save("account", { ...$state.snapshot(account), archived: !account.archived });
		} catch (err) {
			log.error("failed to archive", err);
			failed = true;
		}
	}
</script>

<div class="abt-stack abt-gap-4">
	{#if failed}
		<p class="problem" role="alert">Couldn't save this to the budget. Try again.</p>
	{/if}
	<Table {columns} label="Accounts" actions>
		{#each rows as row (row.account.id)}
			{@const { account, shown, used, actual, cash } = row}
			{@const own = totals(shown)}
			{@const difference = differenceOf(row)}
			<tr>
				<td>
					<button type="button" class="name" onclick={() => onEdit(account)}>{account.name}</button>
					<span class="sub">
						{[
							account.provider,
							account.reference,
							account.ownerId ? ownerName(account.ownerId) : "",
							account.archived ? "Archived" : "",
						]
							.filter(Boolean)
							.join(" · ")}
					</span>
				</td>
				<td class="num">{shown.length}</td>
				<td class="num"><span class="abt-privacy-number">{fmtAmount(own.value, base)}</span></td>
				<td class="num"><Result result={own.result} cost={own.cost} currency={base} /></td>
				{#if showCash}
					<td class="num">
						{#if cash !== null}
							<span class="abt-privacy-number">{fmtAmount(cash, base)}</span>
						{:else if actual}
							<button type="button" class="abt-btn abt-btn--sm" onclick={() => onEdit(account)}
								>Set cash</button
							>
						{/if}
					</td>
				{/if}
				{#if linked}
					<td class="num">
						{#if actual}
							<span class="abt-privacy-number">{fmtMoney(actual.balance)}</span>
						{:else if account.actualAccountId}
							<span class="sub">Account not found</span>
						{/if}
					</td>
					<td class="num">
						{#if difference !== null}<Result result={difference} currency={base} />{/if}
					</td>
				{/if}
				<td class="actions">
					<button
						type="button"
						class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
						aria-label="Edit"
						title="Edit"
						onclick={() => onEdit(account)}><Pencil size={14} /></button
					>
					{#if used}
						<!-- Transactions need their account, so one that was used is archived, not deleted. -->
						<button
							type="button"
							class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
							aria-label={account.archived ? "Restore" : "Archive"}
							title={account.archived ? "Restore" : "Archive"}
							onclick={() => toggleArchived(account)}
						>
							{#if account.archived}<ArchiveRestore size={14} />{:else}<Archive size={14} />{/if}
						</button>
					{:else}
						<button
							type="button"
							class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
							aria-label="Delete"
							title="Delete"
							onclick={() => onDelete(account)}><Trash2 size={14} /></button
						>
					{/if}
				</td>
			</tr>
		{/each}
		{#snippet footer()}
			<tr>
				<td>Total</td>
				<td class="num">{sums.assets}</td>
				<td class="num"><span class="abt-privacy-number">{fmtAmount(sums.value, base)}</span></td>
				<td class="num"><Result result={sums.result} cost={sums.cost} currency={base} /></td>
				{#if showCash}
					<td class="num"
						>{#if tracked}<span class="abt-privacy-number">{fmtAmount(sums.cash, base)}</span
							>{/if}</td
					>
				{/if}
				{#if linked}
					<td class="num"><span class="abt-privacy-number">{fmtMoney(sums.actual)}</span></td>
					<td class="num">
						{#if comparable()}<Result result={sums.difference} currency={base} />{/if}
					</td>
				{/if}
				<td></td>
			</tr>
		{/snippet}
	</Table>
	{#if linked}
		<p>
			The difference is the portfolio's value for all owners{tracked ? ", plus cash," : ""} minus the
			balance in Actual.
			{#if comparable()}
				Update Accounts adds it to the balance, with each account's bank or broker as the payee.
				Cash you haven't invested only counts for accounts with a starting cash, which Set cash
				adds. It then follows Actual's transactions and your purchases and sales.
			{/if}
		</p>
	{/if}
</div>

<style>
	p {
		margin: 0;
		font-size: var(--abt-text-base);
		color: var(--abt-muted);
	}
	.problem {
		color: var(--color-errorText);
	}
</style>
