<script lang="ts">
	import { reloadOnOutsideChange } from "@features/core/overlay-page";
	import WritesMark from "@lib/components/WritesMark.svelte";
	import { Pencil, Trash2 } from "@lucide/svelte";
	import { onMount } from "svelte";
	import { load, portfolio, remove, reset, setOrder } from "../lib/store.svelte";
	import type { Owner, Profile } from "../lib/types";
	import ConfirmDialog from "./ConfirmDialog.svelte";
	import NameDialog from "./NameDialog.svelte";
	import OrderedList from "./OrderedList.svelte";

	/** The settings page's list of owners and profiles, which Portfolio and Insurance share. */
	const _: { ctx: unknown } = $props();

	type Kind = "owner" | "profile";
	type Dialog =
		| { kind: "name"; of: Kind; item?: Owner | Profile }
		| { kind: "delete"; of: Kind; item: Owner | Profile };
	let dialog = $state.raw<Dialog | null>(null);
	const close = () => (dialog = null);

	const data = $derived(portfolio.data);
	const ready = $derived(portfolio.status === "ready");

	onMount(() => {
		reset();
		void load();
		return reloadOnOutsideChange(() => void load());
	});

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

{#snippet list(kind: Kind, items: (Owner | Profile)[], empty: string)}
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
					onclick={() => (dialog = { kind: "name", of: kind, item })}><Pencil size={14} /></button
				>
				<button
					type="button"
					class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
					aria-label="Delete {item.name}"
					disabled={used}
					title={used ? "Still has accounts, transactions or insurances" : undefined}
					onclick={() => (dialog = { kind: "delete", of: kind, item })}><Trash2 size={14} /></button
				>
			{/snippet}
		</OrderedList>
	{:else}
		<p>{empty}</p>
	{/if}
{/snippet}

<div class="owners" data-testid="owners">
	{#if portfolio.status === "failed"}
		<p class="problem" role="alert">Couldn't read the owners from this budget.</p>
		<div>
			<button type="button" class="abt-btn abt-btn--sm" onclick={() => void load()}
				>Try again</button
			>
		</div>
	{:else}
		<div class="abt-repel">
			<p>
				The people who own investments in Portfolio or manage policies in Insurance.
				<WritesMark
					writes="Saves owners and profiles in the budget when you add, edit, reorder or delete them. Your accounts and transactions in Actual are never changed."
				/>
			</p>
			<button
				type="button"
				class="abt-btn abt-btn--sm"
				disabled={!ready}
				onclick={() => (dialog = { kind: "name", of: "owner" })}>Add owner</button
			>
		</div>
		{#if ready}
			{@render list("owner", data.owners, "No owners yet.")}
			<div class="abt-repel profiles">
				<h4 class="abt-label">Profiles</h4>
				<button
					type="button"
					class="abt-btn abt-btn--sm"
					disabled={!data.owners.length}
					onclick={() => (dialog = { kind: "name", of: "profile" })}>Add profile</button
				>
			</div>
			{@render list(
				"profile",
				data.profiles,
				"A profile is a group of owners, such as Parents, to view Portfolio and Insurance by.",
			)}
		{:else}
			<span class="abt-skeleton" style:height="64px" aria-label="Loading owners"></span>
		{/if}
	{/if}
</div>

{#if dialog?.kind === "name"}
	<NameDialog kind={dialog.of} item={dialog.item} onClose={close} />
{:else if dialog?.kind === "delete"}
	{@const { of, item } = dialog}
	<ConfirmDialog
		title="Delete {item.name}?"
		message={of === "owner"
			? "They have no accounts, transactions or insurances, and leave any profile they're in."
			: "The people in it and their records stay."}
		onConfirm={() => remove(of, item.id)}
		onClose={close}
	/>
{/if}

<style>
	.owners {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-3);
	}
	.profiles {
		margin-top: var(--abt-space-3);
	}
	h4 {
		margin: 0;
	}
	p {
		margin: 0;
		font-size: var(--abt-text-sm);
		line-height: 1.5;
		color: var(--abt-muted);
	}
	.abt-repel .abt-btn {
		flex-shrink: 0;
	}
	.who {
		flex: 1;
	}
	.quiet {
		display: block;
		font-size: var(--abt-text-sm);
		color: var(--abt-muted);
	}
	.problem {
		color: var(--color-errorText);
	}
</style>
