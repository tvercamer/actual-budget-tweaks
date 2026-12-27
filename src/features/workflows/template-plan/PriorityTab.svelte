<script lang="ts">
	import Badge from "@lib/components/panel/Badge.svelte";
	import Callout from "@lib/components/panel/Callout.svelte";
	import Row from "@lib/components/panel/Row.svelte";
	import Section from "@lib/components/panel/Section.svelte";
	import { fmtMoney } from "@lib/format/currency";
	import { setValue } from "@lib/store";
	import NamePriorities from "@features/workflows/priority-names/NamePriorities.svelte";
	import { priorityKey } from "@lib/actual/templates/constants";
	import { priorityNames } from "@lib/actual/templates/priority-names.svelte";
	import { statusFor, type SummaryTier } from "@lib/actual/templates/priority-plan";
	import { Pencil } from "@lucide/svelte";
	import { PRIO_COLLAPSE_STORAGE_KEY } from "./constants";
	import { statusBadge, statusTone } from "./status";
	import { templatePlanState } from "./state.svelte";
	import TabSkeleton from "./TabSkeleton.svelte";

	const data = $derived(templatePlanState.priorityData);

	let naming = $state(false);
	const priorities = $derived(
		(data?.tiers ?? []).map((tier) => tier.priority).filter((p) => p != null),
	);

	function isTierCollapsed(tier: SummaryTier): boolean {
		const override = templatePlanState.prioCollapseOverrides[priorityKey(tier.priority)];
		if (override != null) {
			return override;
		}
		return tier.status === "full";
	}

	function setTierOpen(tier: SummaryTier, open: boolean): void {
		templatePlanState.prioCollapseOverrides[priorityKey(tier.priority)] = !open;
		setValue(PRIO_COLLAPSE_STORAGE_KEY, { ...templatePlanState.prioCollapseOverrides });
	}

	function allocatedVsRequested(allocatedCents: number, requestedCents: number): string {
		return allocatedCents === requestedCents
			? fmtMoney(requestedCents)
			: `${fmtMoney(allocatedCents)} / ${fmtMoney(requestedCents)}`;
	}

	function rowMeta(row: SummaryTier["rows"][number], tier: SummaryTier): string | null {
		const otherPriorities = row.priorities.filter((p) => p !== tier.priority && p != null);
		if (otherPriorities.length > 0) {
			return `also @ ${otherPriorities.map((p) => priorityNames.short(p!)).join(", ")}`;
		}
		if (row.source === "goal-cell") {
			return "goal-cell estimate";
		}
		if (row.source === "goal-residual") {
			return "goal residual";
		}
		if (row.source === "parsed-amount") {
			return "parsed estimate";
		}
		if (row.templateCount > 1) {
			return `${row.templateCount} automations`;
		}
		return null;
	}
</script>

{#if !data}
	<TabSkeleton tab="priority" />
{:else if !data.ok}
	<div class="abt-tab-empty">{data.reason || "Unavailable"}</div>
{:else}
	<Section title="Plan summary">
		<Row name="Automation demand" value={fmtMoney(data.totalRequestedCents ?? 0)} />
		<Row
			name="Will allocate"
			value={fmtMoney(data.totalAllocatedCents ?? 0)}
			tone={(data.totalAllocatedCents ?? 0) > 0 ? "positive" : "warning"}
		/>
		<Row
			name="Gap remaining"
			value={fmtMoney(data.gapCents ?? 0)}
			tone={(data.gapCents ?? 0) > 0 ? "warning" : "positive"}
		/>
		<Row
			name="Budgetable funds"
			value={fmtMoney(data.budgetableCents ?? 0)}
			tone={(data.budgetableCents ?? 0) < 0 ? "warning" : "positive"}
		/>

		{#if !data.tiers || data.tiers.length === 0}
			<Callout tone="positive">No categories have an automation.</Callout>
		{:else if data.watermark == null}
			<Callout tone="positive">
				All {data.tiers.length} tier{data.tiers.length === 1 ? "" : "s"} funded by the overwrite plan.
			</Callout>
		{:else}
			{@const watermarkTier = data.tiers.find((t) => t.priority === data.watermark)}
			{@const fundedThrough =
				data.highestFundedPriority != null
					? `Funded through ${priorityNames.inText(data.highestFundedPriority)}. `
					: ""}
			{#if watermarkTier?.status === "partial"}
				<Callout tone="warning">
					{fundedThrough}{priorityNames.title(data.watermark)} partially allocated.
				</Callout>
			{:else}
				<Callout tone="negative">
					{fundedThrough}{priorityNames.title(data.watermark)} and later unfunded.
				</Callout>
			{/if}
		{/if}

		<Callout>
			{#if data.usedDryRun}
				{#if (data.fallbackCount ?? 0) > 0}
					Assumes month-wide overwrite; {data.fallbackCount} categor{data.fallbackCount === 1
						? "y uses"
						: "ies use"}
					goal-cell estimates.
				{:else}
					Assumes month-wide overwrite with budget template.
				{/if}
			{:else}
				Estimate uses goal cells because dry-run data was unavailable.
			{/if}
		</Callout>
	</Section>

	{#if priorityNames.enabled}
		<div class="abt-prio-names">
			<button
				type="button"
				class="abt-btn abt-btn--sm abt-btn--ghost"
				onclick={() => (naming = true)}
			>
				<Pencil size={12} /> Name priorities
			</button>
		</div>
	{/if}

	{#if data.tiers && data.tiers.length > 0}
		{#each data.tiers as tier (priorityKey(tier.priority))}
			{@const badge = statusBadge(tier.status)}
			<Section
				title={priorityNames.title(tier.priority)}
				open={!isTierCollapsed(tier)}
				onToggle={(open) => setTierOpen(tier, open)}
				count={`${tier.rows.length} cat${tier.rows.length === 1 ? "" : "s"}`}
			>
				{#snippet badges()}<Badge tone={badge.tone}>{badge.label}</Badge>{/snippet}
				{#snippet trailing()}{allocatedVsRequested(
						tier.allocatedCents,
						tier.requestedCents,
					)}{/snippet}
				{#each tier.rows as row (row.catId)}
					{@const status = statusFor(row.requestedCents, row.allocatedCents)}
					<Row
						name={row.catName}
						meta={rowMeta(row, tier)}
						value={allocatedVsRequested(row.allocatedCents, row.requestedCents)}
						tone={statusTone(status)}
						dim={status === "none" || tier.status === "none"}
						categoryId={row.catId}
					/>
				{/each}
			</Section>
		{/each}
	{/if}
{/if}

{#if naming}
	<NamePriorities used={priorities} onClose={() => (naming = false)} />
{/if}

<style>
	.abt-prio-names {
		display: flex;
		justify-content: flex-end;
		padding: var(--abt-space-3) var(--abt-space-4) 0;
	}
</style>
