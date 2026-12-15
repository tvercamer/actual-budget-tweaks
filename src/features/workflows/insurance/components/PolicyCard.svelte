<script lang="ts">
	import { formatDate } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import CategoryIcon from "@lib/components/CategoryIcon.svelte";
	import { ownerName } from "@features/workflows/portfolio/lib/store.svelte";
	import { FREQUENCIES, KINDS, fmtPremium } from "../lib/labels";
	import { nextPayment, total } from "../lib/premiums";
	import { insurance } from "../lib/store.svelte";
	import type { Policy } from "../lib/types";
	import Rich from "./Rich.svelte";
	import RowButtons from "./RowButtons.svelte";

	const { policy, onEdit, onDelete }: { policy: Policy; onEdit: () => void; onDelete: () => void } =
		$props();

	const Icon = $derived(KINDS[policy.kind].icon);
	const next = $derived(nextPayment(policy, isoDate()));
	const category = $derived(insurance.categories.find((c) => c.id === policy.categoryId));
	// A category can pay for several policies, whoever manages them, so its spending is compared
	// with all of them together.
	const sharing = $derived(
		insurance.data.policies.filter((p) => p.categoryId && p.categoryId === policy.categoryId),
	);
	const expected = $derived(total(sharing));
	const spent = $derived(insurance.spent[policy.categoryId ?? ""]);

	const facts = $derived(
		[
			[
				"Premium",
				`${fmtPremium(policy.premium, policy.approximate)} ${FREQUENCIES[policy.frequency].per}`,
			],
			["Next payment", next && formatDate(next)],
			["Managed by", policy.managerIds.map(ownerName).join(", ")],
			["Insurer", policy.insurer],
			["Policy number", policy.number],
		].filter((fact): fact is [string, string] => !!fact[1]),
	);
</script>

{#snippet bullets(title: string, items: string[], mark: string)}
	{#if items.length}
		<div class="abt-stack">
			<h4>{title}</h4>
			<ul class={mark}>
				{#each items as item, i (i)}
					<li><Rich text={item} /></li>
				{/each}
			</ul>
		</div>
	{/if}
{/snippet}

<section class="abt-card abt-stack abt-gap-5" aria-label={policy.name}>
	<header>
		<span class="icon"><Icon size={18} strokeWidth={1.75} /></span>
		<div class="title">
			<h3 tabindex="-1">{policy.name}</h3>
			{#if policy.details}<p class="quiet"><Rich text={policy.details} /></p>{/if}
		</div>
		<RowButtons name={policy.name} {onEdit} {onDelete} />
	</header>

	<dl>
		{#each facts as [label, value] (label)}
			<div>
				<dt>{label}</dt>
				<dd class:abt-privacy-number={label === "Premium"}>{value}</dd>
			</div>
		{/each}
		{#if policy.categoryId && insurance.categoriesLoaded}
			<div>
				<dt>Budget category</dt>
				<dd>
					{#if category}
						<CategoryIcon id={category.id} />
						{category.name}
					{:else}
						Category not found
					{/if}
				</dd>
			</div>
			{#if category && spent !== undefined}
				<div>
					<dt>Spent there in the last 12 months</dt>
					<dd>
						<span class="abt-privacy-number">{fmtPremium(spent)}</span>
						<span class="quiet">
							of <span class="abt-privacy-number"
								>{fmtPremium(expected.amount, expected.approximate)}</span
							>
							a year{sharing.length > 1 ? ` for ${sharing.map((p) => p.name).join(" + ")}` : ""}
						</span>
					</dd>
				</div>
			{/if}
		{/if}
	</dl>

	{#if policy.notice}<p class="notice"><Rich text={policy.notice} /></p>{/if}

	{#if policy.covered.length || policy.examples.length || policy.excluded.length || policy.tips.length}
		<div class="columns">
			{#if policy.covered.length}
				<div class="abt-stack">
					<h4>Covered</h4>
					<ul class="covers">
						{#each policy.covered as cover, i (i)}
							<li class:plain={!cover.text}>
								<strong>{cover.title}</strong>
								{#if cover.text}<span><Rich text={cover.text} /></span>{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			<div class="abt-stack abt-gap-5">
				{@render bullets("When to use it", policy.examples, "yes")}
				{@render bullets("Not covered", policy.excluded, "no")}
				{@render bullets("Good to know", policy.tips, "dot")}
			</div>
		</div>
	{/if}

	{#if policy.claimSteps.length}
		<div class="claim abt-stack">
			<h4>How to make a claim</h4>
			<ol>
				{#each policy.claimSteps as step, i (i)}
					<li><Rich text={step} /></li>
				{/each}
			</ol>
		</div>
	{/if}
</section>

<style>
	section {
		container-type: inline-size;
		font-size: var(--abt-text-md);
		line-height: 1.5;
	}
	header {
		display: flex;
		align-items: start;
		gap: var(--abt-space-4);
	}
	.icon {
		display: flex;
		padding: var(--abt-space-3);
		border-radius: var(--abt-radius);
		background: var(--abt-ink-2);
	}
	.title {
		flex: 1;
		min-width: 0;
	}
	h3,
	h4,
	p,
	ul,
	ol,
	dl,
	dd {
		margin: 0;
		padding: 0;
	}
	h3 {
		font-size: var(--abt-text-xl);
		font-weight: 600;
		outline: none;
	}
	h4 {
		font-size: var(--abt-text-base);
		font-weight: 600;
		color: var(--abt-muted);
	}
	.quiet,
	dt {
		font-size: var(--abt-text-base);
		font-weight: 400;
		color: var(--abt-muted);
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abt-space-4) var(--abt-space-6);
	}
	dd {
		font-weight: 500;
	}
	.notice {
		padding: var(--abt-space-4);
		border-radius: var(--abt-radius);
		background: var(--abt-warning-1);
	}
	.columns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
		align-items: start;
		gap: var(--abt-space-5) var(--abt-space-6);
	}
	ul {
		list-style: none;
	}
	.covers li {
		display: grid;
		grid-template-columns: minmax(90px, 30%) 1fr;
		gap: var(--abt-space-4);
		padding: var(--abt-space-3) 0;
		border-top: 1px solid var(--abt-line);
	}
	.covers li:first-child {
		border-top: 0;
		padding-top: 0;
	}
	.covers li.plain {
		display: block;
	}
	.covers strong {
		font-weight: 500;
	}
	ul.yes,
	ul.no,
	ul.dot,
	ol {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
		padding-left: var(--abt-space-5);
	}
	ul.dot {
		list-style: disc;
	}
	.yes li::marker {
		content: "✓  ";
		color: var(--color-budgetNumberPositive);
	}
	.no li::marker {
		content: "✕  ";
		color: var(--color-errorText);
	}
	.claim {
		padding: var(--abt-space-4) var(--abt-space-5);
		border-radius: var(--abt-radius);
		background: var(--abt-ink-1);
	}
</style>
