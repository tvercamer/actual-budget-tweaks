<script lang="ts">
	import { decimalMark } from "@lib/format/currency";
	import { isoDate } from "@lib/format/months";
	import { parseDecimal, toInput } from "../lib/numbers";
	import { baseCurrency, comparable, newId, portfolio, save } from "../lib/store.svelte";
	import type { PortfolioAccount } from "../lib/types";
	import Field from "./Field.svelte";
	import FormDialog from "./FormDialog.svelte";

	const { account, onClose }: { account?: PortfolioAccount; onClose: () => void } = $props();

	// A copy to edit; the dialog is mounted anew for each account.
	// svelte-ignore state_referenced_locally
	const draft = $state<PortfolioAccount>(
		account
			? { ...account }
			: {
					id: newId(),
					name: "",
					provider: "",
					reference: "",
					ownerId: null,
					actualAccountId: null,
					cash: null,
					archived: false,
				},
	);

	// One portfolio account per account in Actual, so a balance is never compared twice.
	const linkable = $derived(
		portfolio.actualAccounts.filter(
			(a) =>
				a.id === draft.actualAccountId ||
				(!a.closed &&
					!portfolio.data.accounts.some((p) => p.id !== draft.id && p.actualAccountId === a.id)),
		),
	);

	const UNLINKED = "unlinked";
	// Which account it is names it, so the choice comes first and is only skipped without any.
	// svelte-ignore state_referenced_locally
	let choice = $state(
		draft.actualAccountId ?? (account || !portfolio.actualAccounts.length ? UNLINKED : ""),
	);
	const linkedName = $derived(linkable.find((a) => a.id === choice)?.name);
	const name = $derived(choice === UNLINKED ? draft.name.trim() : (linkedName ?? draft.name));

	const mark = decimalMark();
	// svelte-ignore state_referenced_locally
	let cashText = $state(draft.cash ? toInput(draft.cash.amount, mark) : "");
	// svelte-ignore state_referenced_locally
	let cashDate = $state(draft.cash?.date ?? isoDate());
	const cashAmount = $derived(cashText.trim() ? parseDecimal(cashText, mark) : null);
	const cashValid = $derived(!cashText.trim() || (cashAmount !== null && !!cashDate));
	/** Cash follows Actual's transactions, so it needs a linked account in the same currency. */
	const canTrack = $derived(choice !== UNLINKED && comparable());

	function cashToSave(): PortfolioAccount["cash"] {
		if (!canTrack) {
			return choice === UNLINKED ? null : ($state.snapshot(draft).cash ?? null);
		}
		return cashAmount === null ? null : { amount: cashAmount, date: cashDate };
	}
</script>

<FormDialog
	title={account ? "Edit account" : "Add account"}
	valid={!!choice && !!name && (!canTrack || cashValid)}
	onSubmit={() =>
		save("account", {
			...$state.snapshot(draft),
			name,
			actualAccountId: choice === UNLINKED ? null : choice,
			cash: cashToSave(),
		})}
	{onClose}
>
	<Field
		label="Account in Actual"
		hint={choice === UNLINKED
			? "Without a link there's no balance to compare with."
			: "Gives this account its name and the balance to compare with. Only Update Accounts adds transactions to it."}
		wide
	>
		<select class="abt-input" bind:value={choice}>
			<option value="" disabled>Choose an account</option>
			{#each linkable as actual (actual.id)}
				<option value={actual.id}>{actual.name}{actual.closed ? " (closed)" : ""}</option>
			{/each}
			{#if draft.actualAccountId && !linkable.some((a) => a.id === draft.actualAccountId)}
				<option value={draft.actualAccountId}>{draft.name} (not found)</option>
			{/if}
			<option value={UNLINKED}>Not in Actual</option>
		</select>
	</Field>
	{#if choice === UNLINKED}
		<Field label="Name" wide>
			<input class="abt-input" bind:value={draft.name} placeholder="Long-term investments" />
		</Field>
	{/if}
	<Field
		label="Bank or broker (optional)"
		hint={choice === UNLINKED ? undefined : "Also the payee Update Accounts uses."}
	>
		<input class="abt-input" bind:value={draft.provider} />
	</Field>
	<Field label="Reference (optional)">
		<input class="abt-input" bind:value={draft.reference} placeholder="•••• 1234" />
	</Field>
	{#if canTrack}
		<Field
			label="Starting cash ({baseCurrency()}, optional)"
			error={cashText.trim() && cashAmount === null ? "Enter a number." : null}
			hint="Not invested at the end of that day. Leave it empty to leave cash out."
		>
			<input class="abt-input abt-input--num" inputmode="decimal" bind:value={cashText} />
		</Field>
		<Field
			label="On"
			hint="Later transactions in Actual, purchases and sales change it from there."
		>
			<input class="abt-input" type="date" bind:value={cashDate} />
		</Field>
	{/if}
	{#if portfolio.data.owners.length}
		<Field label="Owner" hint="New transactions in this account start out assigned to them." wide>
			<select class="abt-input" bind:value={draft.ownerId}>
				<option value={null}>No one</option>
				{#each portfolio.data.owners as owner (owner.id)}
					<option value={owner.id}>{owner.name}</option>
				{/each}
			</select>
		</Field>
	{/if}
</FormDialog>
