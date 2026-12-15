<script lang="ts">
	import { formatDate } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import CategoryIcon from "@lib/components/CategoryIcon.svelte";
	import OrderHandle from "@features/workflows/portfolio/components/OrderHandle.svelte";
	import Table, { type Column } from "@features/workflows/portfolio/components/Table.svelte";
	import { ownerName, portfolio } from "@features/workflows/portfolio/lib/store.svelte";
	import { Reorder } from "@features/workflows/portfolio/lib/reorder.svelte";
	import { fmtPremium } from "../lib/labels";
	import { nextPayment, perYear, total } from "../lib/premiums";
	import { insurance, policiesInView, setOrder } from "../lib/store.svelte";

	/** Every policy in a row, to find one, put them in order and see what they cost together. */
	const { onOpen }: { onOpen: (id: string) => void } = $props();

	type Key = "name" | "number" | "manager" | "category" | "next" | "year";
	const people = $derived(portfolio.data.owners.length > 0);
	const columns = $derived<Column<Key>[]>([
		{ key: "name", label: "Insurance" },
		{ key: "number", label: "Policy number" },
		...(people ? [{ key: "manager" as const, label: "Managed by" }] : []),
		{ key: "category", label: "Budget category" },
		{ key: "next", label: "Next payment" },
		{ key: "year", label: "Per year", num: true },
	]);
	const policies = $derived(policiesInView());
	const reorder = new Reorder(
		() => policies.map((policy) => policy.id),
		(ids) => setOrder("policy", ids),
	);
	const sum = $derived(total(policies));
	const categories = $derived(new Map(insurance.categories.map((c) => [c.id, c.name])));
</script>

<Table {columns} label="Insurances">
	{#each policies as policy (policy.id)}
		{@const next = nextPayment(policy, isoDate())}
		{@const category = categories.get(policy.categoryId ?? "")}
		<tr
			class:dragged={reorder.dragged === policy.id}
			class:before={reorder.over?.id === policy.id && !reorder.over.after}
			class:after={reorder.over?.id === policy.id && reorder.over.after}
			ondragover={(e) => reorder.dragOver(e, policy.id)}
			ondrop={(e) => reorder.drop(e)}
		>
			<td>
				<div class="first">
					{#if policies.length > 1}
						<OrderHandle {reorder} id={policy.id} label={policy.name} />
					{/if}
					<button type="button" class="name" onclick={() => onOpen(policy.id)}>{policy.name}</button
					>
				</div>
			</td>
			<td>
				{policy.number}
				{#if policy.insurer}<span class="sub">{policy.insurer}</span>{/if}
			</td>
			{#if people}<td>{policy.managerIds.map(ownerName).join(", ")}</td>{/if}
			<td>
				{#if category}
					<CategoryIcon id={policy.categoryId} />
					{category}
				{/if}
			</td>
			<td>{next ? formatDate(next) : ""}</td>
			<td class="num">
				<span class="abt-privacy-number">{fmtPremium(perYear(policy), policy.approximate)}</span>
			</td>
		</tr>
	{/each}
	{#snippet footer()}
		<tr>
			<td colspan={columns.length - 1}>Total</td>
			<td class="num">
				<span class="abt-privacy-number">{fmtPremium(sum.amount, sum.approximate)}</span>
			</td>
		</tr>
	{/snippet}
</Table>
{#if reorder.failed}
	<p role="alert">Couldn't save the order. Try again.</p>
{/if}

<style>
	.first {
		display: flex;
		align-items: center;
		gap: var(--abt-space-2);
	}
	.dragged {
		opacity: 0.4;
	}
	.before td {
		box-shadow: inset 0 2px var(--abt-accent);
	}
	.after td {
		box-shadow: inset 0 -2px var(--abt-accent);
	}
	p {
		margin: 0;
		font-size: var(--abt-text-base);
		color: var(--color-errorText);
	}
</style>
