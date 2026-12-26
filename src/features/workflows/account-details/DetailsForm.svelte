<script lang="ts">
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import { Plus, Trash2 } from "@lucide/svelte";
	import { cleanDetails, hasIbanTypo, type AccountDetails } from "./details";

	const {
		title,
		details,
		banks,
		holders,
		onSave,
		onClose,
	}: {
		title: string;
		details: AccountDetails;
		banks: string[];
		holders: string[];
		onSave: (details: AccountDetails) => Promise<void>;
		onClose: () => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	const draft = $state<AccountDetails>($state.snapshot(details));
	const listId = `abt-ad-${Math.random().toString(36).slice(2, 8)}`;
</script>

{#snippet remove(label: string, onRemove: () => void)}
	<button
		type="button"
		class="abt-btn abt-btn--icon abt-btn--ghost"
		aria-label={label}
		title="Remove"
		onclick={onRemove}><Trash2 size={14} /></button
	>
{/snippet}

<FormDialog {title} onSubmit={() => onSave(cleanDetails($state.snapshot(draft)))} {onClose}>
	<Field label="Bank">
		<input class="abt-input" list="{listId}-banks" bind:value={draft.bank} />
	</Field>
	<Field label="Account holder">
		<input class="abt-input" list="{listId}-holders" bind:value={draft.holder} />
	</Field>
	<Field
		label="Account number"
		hint={hasIbanTypo(draft.number) ? "This IBAN isn't valid. Check it for a typo." : undefined}
	>
		<input class="abt-input" bind:value={draft.number} placeholder="IBAN or other number" />
	</Field>
	<Field label="BIC">
		<input class="abt-input" bind:value={draft.bic} />
	</Field>
	<datalist id="{listId}-banks">
		{#each banks as bank (bank)}<option value={bank}></option>{/each}
	</datalist>
	<datalist id="{listId}-holders">
		{#each holders as holder (holder)}<option value={holder}></option>{/each}
	</datalist>

	<fieldset>
		<legend>Cards</legend>
		{#each draft.cards as card, i (card)}
			<div class="line card">
				<input
					class="abt-input name"
					bind:value={card.name}
					aria-label="Name of card {i + 1}"
					placeholder="Debit card"
				/>
				<input
					class="abt-input"
					bind:value={card.number}
					aria-label="Number of card {i + 1}"
					placeholder="Card number"
					inputmode="numeric"
				/>
				<input
					class="abt-input"
					bind:value={card.expires}
					aria-label="Expiry date of card {i + 1}"
					placeholder="MM/YY"
				/>
				{@render remove(`Remove card ${i + 1}`, () => draft.cards.splice(i, 1))}
			</div>
		{/each}
		<button
			type="button"
			class="abt-btn abt-btn--sm"
			onclick={() => draft.cards.push({ name: "", number: "", expires: "" })}
			><Plus size={14} />Add card</button
		>
	</fieldset>

	<fieldset>
		<legend>Other details</legend>
		{#each draft.extras as extra, i (extra)}
			<div class="line extra">
				<input
					class="abt-input name"
					bind:value={extra.label}
					aria-label="Name of detail {i + 1}"
					placeholder="Customer number"
				/>
				<input
					class="abt-input"
					bind:value={extra.value}
					aria-label="Value of detail {i + 1}"
					placeholder="Number, link or text"
				/>
				{@render remove(`Remove detail ${i + 1}`, () => draft.extras.splice(i, 1))}
			</div>
		{/each}
		<button
			type="button"
			class="abt-btn abt-btn--sm"
			onclick={() => draft.extras.push({ label: "", value: "" })}
			><Plus size={14} />Add detail</button
		>
	</fieldset>

	<p class="warning">
		These are saved in the budget, where everyone who can open it can read them. Don't add PINs,
		passwords or a card's security code.
	</p>
</FormDialog>

<style>
	fieldset {
		grid-column: 1 / -1;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--abt-space-3);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0 0 var(--abt-space-2);
		font-size: var(--abt-text-sm);
		font-weight: 500;
		color: var(--abt-muted);
	}
	.line {
		display: grid;
		gap: var(--abt-space-3);
		width: 100%;
	}
	.line .abt-input {
		width: 100%;
		min-width: 0;
	}
	.card {
		grid-template-columns: minmax(0, 3fr) minmax(0, 4fr) 72px auto;
	}
	.extra {
		grid-template-columns: minmax(0, 3fr) minmax(0, 4fr) auto;
	}
	/* On a phone, a row's name goes above the rest. */
	@media (max-width: 511px) {
		.name {
			grid-column: 1 / -1;
		}
		.card {
			grid-template-columns: minmax(0, 1fr) 72px auto;
		}
		.extra {
			grid-template-columns: minmax(0, 1fr) auto;
		}
	}
	.warning {
		color: var(--abt-muted);
	}
</style>
