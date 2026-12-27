<script lang="ts">
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import Picker from "@lib/components/Picker.svelte";
	import { fmtMoney } from "@lib/format/currency";
	import { formatDayMonth } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import type { ClaimState } from "../lib/settle";
	import { availablePayments, countPayment, setSettled } from "../lib/store.svelte";

	/** For what isn't recognized by itself: cash, or a payment by someone else. */
	const { state: current, onClose }: { state: ClaimState; onClose: () => void } = $props();

	let paymentId = $state<string | null>(null);
	let date = $state(isoDate());
	const payments = availablePayments();
	const payment = $derived(payments.find(({ id }) => id === paymentId));
	const sections = [
		{
			id: "payments",
			items: payments.map((p) => ({
				id: p.id,
				name: `${p.payeeName}, ${formatDayMonth(p.date)}, ${fmtMoney(p.left)}`,
			})),
		},
	];
	const rest = $derived(payment ? current.remaining - payment.left : 0);

	const submit = () =>
		payment ? countPayment(payment, [current]) : setSettled(current.claim, date);
</script>

<FormDialog
	title="Mark as paid back"
	submitLabel="Mark"
	valid={!!payment || !!date}
	onSubmit={submit}
	{onClose}
>
	<p>
		{current.personName} owes
		<span class="abt-privacy-number">{fmtMoney(current.remaining)}</span>
		{current.claim.description && `for ${current.claim.description}`}.
	</p>
	<div class="group">
		<span class="label">Paid with</span>
		<Picker
			{sections}
			value={paymentId}
			label="Paid with"
			placeholder="Cash, or not in the budget"
			clearLabel="Cash, or not in the budget"
			searchLabel="Search payments"
			noun="payments"
			onPick={(id) => (paymentId = id)}
		/>
	</div>
	{#if !payment}
		<Field label="On">
			<input class="abt-input" type="date" bind:value={date} />
		</Field>
	{:else if rest > 0}
		<p class="hint">
			<span class="abt-privacy-number">{fmtMoney(rest)}</span> stays open.
		</p>
	{/if}
</FormDialog>

<style>
	.group {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
		min-width: 0;
	}
	.label {
		font-size: var(--abt-text-sm);
		font-weight: 500;
		color: var(--abt-muted);
	}
	.hint {
		color: var(--abt-muted);
	}
</style>
