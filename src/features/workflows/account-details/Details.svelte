<script lang="ts">
	import { query, send } from "@lib/actual/actual-api";
	import Dialog from "@lib/components/Dialog.svelte";
	import { createLogger } from "@lib/logger";
	import type { Account } from "@lib/types/actual-schema";
	import {
		detailsKey,
		emptyDetails,
		isEmpty,
		knownNames,
		parseDetails,
		type AccountDetails,
	} from "./details";
	import DetailsForm from "./DetailsForm.svelte";
	import Value from "./Value.svelte";

	const log = createLogger("account-details");

	const { accountId, onClose }: { accountId: string; onClose: () => void } = $props();

	let status = $state<"loading" | "failed" | "view" | "edit">("loading");
	let name = $state("");
	let details = $state.raw<AccountDetails>(emptyDetails());
	let known = $state.raw({ banks: [] as string[], holders: [] as string[] });

	async function load() {
		try {
			const [prefs, accounts] = await Promise.all([
				send<Record<string, string | null | undefined>>("preferences/get"),
				query<Account[]>("accounts"),
			]);
			details = parseDetails(prefs[detailsKey(accountId)]);
			known = knownNames(prefs);
			name = accounts.find((account) => account.id === accountId)?.name ?? "Account";
			status = isEmpty(details) ? "edit" : "view";
		} catch (err) {
			log.error("failed to load", err);
			status = "failed";
		}
	}
	void load();

	async function save(next: AccountDetails) {
		// Actual can't delete a preference row, so removed details are an empty one.
		await send("preferences/save", {
			id: detailsKey(accountId),
			value: isEmpty(next) ? null : JSON.stringify(next),
		});
		details = next;
	}
</script>

{#if status === "edit"}
	<DetailsForm
		title="Details of {name}"
		{details}
		banks={known.banks}
		holders={known.holders}
		onSave={save}
		onClose={() => (isEmpty(details) ? onClose() : (status = "view"))}
	/>
{:else if status === "view"}
	<Dialog title={name} label="Details of {name}" class="abt-ad-dialog" {onClose}>
		<dl class="abt-dialog__body">
			{#if details.bank}<Value label="Bank" value={details.bank} />{/if}
			{#if details.holder}<Value label="Account holder" value={details.holder} />{/if}
			{#if details.number}
				<Value label="Account number" value={details.number} kind="number" />
			{/if}
			{#if details.bic}<Value label="BIC" value={details.bic} />{/if}
			{#each details.cards as card, i (i)}
				<Value
					label={card.name || "Card"}
					value={card.number}
					note={card.expires && `Expires ${card.expires}`}
					kind="card"
				/>
			{/each}
			{#each details.extras as extra, i (i)}
				<Value label={extra.label || "Other"} value={extra.value} kind="rich" />
			{/each}
		</dl>
		{#snippet footer()}
			<button type="button" class="abt-btn" onclick={() => (status = "edit")}>Edit</button>
		{/snippet}
	</Dialog>
{:else if status === "failed"}
	<Dialog title="Account details" {onClose}>
		<p class="abt-dialog__body" role="alert">Couldn't read this account's details. Try again.</p>
	</Dialog>
{/if}

<style>
	:global(.abt-ad-dialog) {
		--abt-dialog-w: 420px;
	}
	dl,
	p {
		margin: 0;
	}
	dl {
		display: block;
	}
</style>
