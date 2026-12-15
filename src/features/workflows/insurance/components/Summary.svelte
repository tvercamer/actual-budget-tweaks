<script lang="ts">
	import { formatDate } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import CategoryIcon from "@lib/components/CategoryIcon.svelte";
	import Table, { type Column } from "@features/workflows/portfolio/components/Table.svelte";
	import { ownerName, portfolio } from "@features/workflows/portfolio/lib/store.svelte";
	import { fmtPremium } from "../lib/labels";
	import { nextPayment, perYear, total } from "../lib/premiums";
	import { insurance, policiesInView } from "../lib/store.svelte";

	/** Every policy in a row, to find one and see what they cost together. */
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
	const sum = $derived(total(policies));
	const categories = $derived(new Map(insurance.categories.map((c) => [c.id, c.name])));
</script>

<Table {columns} label="Insurances">
	{#each policies as policy (policy.id)}
		{@const next = nextPayment(policy, isoDate())}
		{@const category = categories.get(policy.categoryId ?? "")}
		<tr>
			<td>
				<button type="button" class="name" onclick={() => onOpen(policy.id)}>{policy.name}</button>
				{#if policy.insurer}<span class="sub">{policy.insurer}</span>{/if}
			</td>
			<td>{policy.number}</td>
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
