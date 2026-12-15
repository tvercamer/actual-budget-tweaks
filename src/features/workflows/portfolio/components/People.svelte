<script lang="ts" module>
	import type { Owner, Profile } from "../lib/types";

	export interface PeopleActions {
		onEdit: (kind: "owner" | "profile", item?: Owner | Profile) => void;
		/** `message` says what deleting leaves behind. */
		onDelete: (kind: "owner" | "profile", item: Owner | Profile, message: string) => void;
	}
</script>

<script lang="ts">
	import { Pencil, Trash2 } from "@lucide/svelte";
	import { portfolio, setOrder } from "../lib/store.svelte";
	import OrderedList from "./OrderedList.svelte";

	/** The cards listing owners and profiles, on the setup page of both Portfolio and Insurance. */
	const { onEdit, onDelete }: PeopleActions = $props();

	const data = $derived(portfolio.data);
	const inUse = (id: string) =>
		portfolio.managerIds.has(id) ||
		data.accounts.some((a) => a.ownerId === id) ||
		data.transactions.some((tx) => tx.allocations.some((a) => a.ownerId === id));
	const ownersOf = ({ ownerIds }: Profile) =>
		data.owners
			.filter((owner) => ownerIds.includes(owner.id))
			.map((owner) => owner.name)
			.join(", ");
</script>

{#snippet list(kind: "owner" | "profile", items: (Owner | Profile)[], empty: string)}
	{#if items.length}
		<OrderedList {items} label={(item) => item.name} onOrder={(ids) => setOrder(kind, ids)}>
			{#snippet row(item: Owner | Profile)}
				{@const used = kind === "owner" && inUse(item.id)}
				<span class="who">
					{item.name}
					{#if "ownerIds" in item}
						<span class="quiet">{ownersOf(item)}</span>
					{/if}
				</span>
				<button
					type="button"
					class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
					aria-label="Edit {item.name}"
					onclick={() => onEdit(kind, item)}><Pencil size={14} /></button
				>
				<button
					type="button"
					class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
					aria-label="Delete {item.name}"
					disabled={used}
					title={used ? "Still has accounts, transactions or insurances" : undefined}
					onclick={() =>
						onDelete(
							kind,
							item,
							kind === "owner"
								? "They have no accounts, transactions or insurances, and leave any profile they're in."
								: "The people in it and their records stay.",
						)}><Trash2 size={14} /></button
				>
			{/snippet}
		</OrderedList>
	{:else}
		<p>{empty}</p>
	{/if}
{/snippet}

<section class="abt-card abt-stack abt-gap-4">
	<div class="abt-repel">
		<h3>Owners</h3>
		<button type="button" class="abt-btn abt-btn--sm" onclick={() => onEdit("owner")}
			>Add owner</button
		>
	</div>
	{@render list(
		"owner",
		data.owners,
		"Add the people in your household to record who owns an investment or manages an insurance. Portfolio and Insurance share this list.",
	)}
</section>
<section class="abt-card abt-stack abt-gap-4">
	<div class="abt-repel">
		<h3>Profiles</h3>
		<button
			type="button"
			class="abt-btn abt-btn--sm"
			disabled={!data.owners.length}
			onclick={() => onEdit("profile")}>Add profile</button
		>
	</div>
	{@render list(
		"profile",
		data.profiles,
		"A profile is a group of owners, such as Parents, to view Portfolio and Insurance by.",
	)}
</section>

<style>
	h3 {
		margin: 0;
		font-size: var(--abt-text-lg);
		font-weight: 600;
	}
	p {
		margin: 0;
		font-size: var(--abt-text-base);
		line-height: 1.5;
		color: var(--abt-muted);
	}
	.who {
		flex: 1;
	}
	.quiet {
		display: block;
		font-size: var(--abt-text-sm);
		color: var(--abt-muted);
	}
</style>
