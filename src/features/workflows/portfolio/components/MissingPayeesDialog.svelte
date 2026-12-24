<script lang="ts">
	import { saveProviders } from "../lib/store.svelte";
	import type { PortfolioAccount } from "../lib/types";
	import Field from "./Field.svelte";
	import FormDialog from "./FormDialog.svelte";

	/** Fills in the bank or broker of accounts without one, then carries on updating. */
	const {
		accounts,
		onSaved,
		onClose,
	}: { accounts: PortfolioAccount[]; onSaved: () => Promise<void>; onClose: () => void } = $props();

	const providers = $state<Record<string, string>>({});

	async function submit() {
		await saveProviders($state.snapshot(providers));
		await onSaved();
	}
</script>

<FormDialog
	title="Which bank or broker?"
	submitLabel="Update Accounts"
	valid={accounts.every(({ id }) => providers[id]?.trim())}
	onSubmit={submit}
	{onClose}
>
	<p>
		Update Accounts uses it as the payee, and {accounts.length === 1
			? "this account has"
			: "these accounts have"} none yet. It's saved with the account, where you can change it later.
	</p>
	{#each accounts as { id, name } (id)}
		<Field label={name} wide>
			<input class="abt-input" bind:value={providers[id]} />
		</Field>
	{/each}
</FormDialog>
