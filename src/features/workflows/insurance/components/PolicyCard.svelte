<script lang="ts">
	import { formatDate } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import { ChevronDown, ChevronRight } from "@lucide/svelte";
	import CategoryIcon from "@lib/components/CategoryIcon.svelte";
	import { ownerName } from "@features/workflows/portfolio/lib/store.svelte";
	import { FREQUENCIES, KINDS, fmtPremium } from "../lib/labels";
	import { nextPayment, perYear, total } from "../lib/premiums";
	import { isDue } from "../lib/reminders";
	import { insurance, setOpen } from "../lib/store.svelte";
	import type { Policy } from "../lib/types";
	import DueDate from "./DueDate.svelte";
	import Rich from "./Rich.svelte";
	import RowButtons from "./RowButtons.svelte";

	const { policy, onEdit, onDelete }: { policy: Policy; onEdit: () => void; onDelete: () => void } =
		$props();

	const open = $derived(insurance.open.includes(policy.id));
	const toCheck = $derived(
		insurance.data.todos.filter((todo) => todo.policyId === policy.id && !todo.done),
	);
	const due = $derived(toCheck.some((todo) => isDue(todo, isoDate())));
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

	const yearly = $derived(fmtPremium(perYear(policy), policy.approximate));
	const managers = $derived(policy.managerIds.map(ownerName).join(", "));
	const used = $derived(
		spent === undefined || expected.amount <= 0
			? null
			: Math.min(100, Math.max(0, (spent / expected.amount) * 100)),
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

<section class="abt-card" aria-label={policy.name}>
	<header>
		<span class="icon"><Icon size={18} strokeWidth={1.75} /></span>
		<div class="title">
			<h3>
				<button
					type="button"
					class="toggle"
					aria-expanded={open}
					onclick={() => setOpen([policy.id], !open)}
				>
					{policy.name}
					{#if open}<ChevronDown size={16} />{:else}<ChevronRight size={16} />{/if}
				</button>
			</h3>
			{#if policy.details}<p class="quiet"><Rich text={policy.details} /></p>{/if}
		</div>
		{#if toCheck.length}
			<span class="count" class:due>{toCheck.length} to check</span>
		{/if}
		{#if !open}
			<div class="glance">
				<span><span class="abt-privacy-number">{yearly}</span> a year</span>
				{#if next}<span class="quiet">Next payment {formatDate(next)}</span>{/if}
			</div>
		{/if}
		<RowButtons name={policy.name} {onEdit} {onDelete} />
	</header>

	{#if open}
		<div class="abt-stack abt-gap-5 details">
			<dl>
				<div>
					<dt>Premium</dt>
					<dd class="main">
						<span class="abt-privacy-number">{fmtPremium(policy.premium, policy.approximate)}</span>
					</dd>
					<dd class="quiet">
						{FREQUENCIES[policy.frequency].per}{#if policy.frequency !== "yearly"}, <span
								class="abt-privacy-number">{yearly}</span
							> a year{/if}
					</dd>
				</div>
				{#if next}
					<div>
						<dt>Next payment</dt>
						<dd class="main">{formatDate(next)}</dd>
					</div>
				{/if}
				{#if policy.number || policy.insurer}
					<div>
						<dt>{policy.number ? "Policy number" : "Insurer"}</dt>
						<dd class="main">{policy.number || policy.insurer}</dd>
						{#if policy.number && policy.insurer}<dd class="quiet">{policy.insurer}</dd>{/if}
					</div>
				{/if}
				{#if managers}
					<div>
						<dt>Managed by</dt>
						<dd class="main">{managers}</dd>
					</div>
				{/if}
				{#if policy.categoryId && insurance.categoriesLoaded}
					<div>
						<dt>Budget category</dt>
						<dd class="main">
							{#if category}
								<CategoryIcon id={category.id} />
								{category.name}
							{:else}
								Category not found
							{/if}
						</dd>
					</div>
					{#if category && spent !== undefined}
						<div class="spent">
							<dt>Spent here this year</dt>
							<dd class="main">
								<span class="abt-privacy-number">{fmtPremium(spent)}</span>
								<span class="quiet">
									of <span class="abt-privacy-number"
										>{fmtPremium(expected.amount, expected.approximate)}</span
									> a year
								</span>
							</dd>
							{#if used !== null}
								<dd class="bar abt-privacy-number" aria-hidden="true">
									<span style:width="{used}%"></span>
								</dd>
							{/if}
							{#if sharing.length > 1}
								<dd class="quiet">For {sharing.map((p) => p.name).join(" + ")}</dd>
							{/if}
						</div>
					{/if}
				{/if}
			</dl>

			{#if toCheck.length}
				<div class="abt-stack">
					<h4>To check</h4>
					<ul class="check">
						{#each toCheck as todo (todo.id)}
							<li>
								<Rich text={todo.text} />
								{#if todo.due}<DueDate {todo} />{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/if}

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
		position: relative;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abt-space-4);
	}
	.icon {
		display: flex;
		padding: var(--abt-space-3);
		border-radius: var(--abt-radius);
		background: var(--abt-ink-2);
	}
	.title {
		flex: 1 1 200px;
		min-width: 0;
	}
	/* The whole heading folds the card; its links and buttons sit above that. */
	.toggle {
		display: inline-flex;
		align-items: center;
		gap: var(--abt-space-2);
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.toggle::after {
		content: "";
		position: absolute;
		inset: 0;
		border-radius: var(--abt-radius);
	}
	.toggle:focus-visible {
		outline: none;
	}
	.toggle:focus-visible::after {
		outline: 2px solid var(--abt-accent);
		outline-offset: var(--abt-space-2);
	}
	header :global(.abt-btn),
	header :global(a) {
		position: relative;
		z-index: 1;
	}
	.glance {
		display: flex;
		flex-direction: column;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	.count {
		padding: var(--abt-space-1) var(--abt-space-3);
		border-radius: var(--abt-radius-pill);
		background: var(--abt-ink-2);
		font-size: var(--abt-text-sm);
		white-space: nowrap;
	}
	.count.due {
		background: var(--abt-warning-2);
		font-weight: 500;
	}
	.details {
		margin-top: var(--abt-space-5);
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
		overflow: hidden;
		border-radius: var(--abt-radius);
		background: var(--abt-ink-1);
	}
	/* Each row of facts fills the card's width. */
	dl > div {
		flex: 1 1 150px;
		min-width: 0;
		padding: var(--abt-space-4) var(--abt-space-5);
		overflow-wrap: anywhere;
	}
	dl > .spent {
		flex: 2 1 260px;
	}
	.main {
		font-size: var(--abt-text-lg);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.bar {
		height: 6px;
		margin: var(--abt-space-2) 0;
		overflow: hidden;
		border-radius: var(--abt-radius-pill);
		background: var(--abt-ink-3);
	}
	.bar span {
		display: block;
		height: 100%;
		background: var(--abt-data);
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
	ul.check,
	ol {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
		padding-left: var(--abt-space-5);
	}
	ul.dot,
	ul.check {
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
