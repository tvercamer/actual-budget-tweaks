<script lang="ts">
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import { formatMoneyInput, parseMoney } from "@lib/format/currency";
	import type { ClaimState } from "../lib/settle";
	import { updateClaim } from "../lib/store.svelte";
	import PayeeList from "./PayeeList.svelte";

	/** Changes one person's claim. */
	const { state: current, onClose }: { state: ClaimState; onClose: () => void } = $props();

	// A copy to edit; the dialog is mounted anew for each claim.
	// svelte-ignore state_referenced_locally
	const { claim, personName } = current;
	let name = $state(personName);
	let text = $state(formatMoneyInput(claim.amount));
	let description = $state(claim.description);
	let date = $state(claim.date);
	const amount = $derived(parseMoney(text) ?? 0);
	const listId = `abt-rb-${Math.random().toString(36).slice(2, 8)}`;
</script>

<FormDialog
	title="Edit reimbursement"
	valid={!!name.trim() && amount > 0 && !!date}
	onSubmit={() => updateClaim({ ...claim, amount, description: description.trim(), date }, name)}
	{onClose}
>
	<Field label="Who owes you">
		<input class="abt-input" list={listId} bind:value={name} />
	</Field>
	<Field label="Amount">
		<input class="abt-input abt-input--num" inputmode="decimal" bind:value={text} />
	</Field>
	<PayeeList id={listId} />
	<Field label="What it was for">
		<input class="abt-input" bind:value={description} />
	</Field>
	<Field label="Paid on" hint="Only payments from then on count.">
		<input class="abt-input" type="date" bind:value={date} />
	</Field>
</FormDialog>
