<script lang="ts">
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import type { ImportPlan } from "../lib/records";
	import { saveImport } from "../lib/store.svelte";

	/** What an import would change, saved only once it's confirmed. */
	const { plan, onClose }: { plan: ImportPlan; onClose: () => void } = $props();

	const lines = $derived(
		[
			plan.policies.length && `Insurances: ${plan.policies.map((p) => p.name).join(", ")}`,
			plan.contacts.length &&
				`Contacts: ${plan.contacts.map((c) => c.label || c.value).join(", ")}`,
			plan.todos.length && `Items to check: ${plan.todos.length}`,
			plan.unchanged && `Already here, left as is: ${plan.unchanged}`,
			plan.skipped && `Skipped, without a name or text: ${plan.skipped}`,
		].filter((line) => typeof line === "string"),
	);
	const empty = $derived(!plan.added && !plan.changed);
</script>

<FormDialog
	title="Import insurances"
	submitLabel="Import"
	valid={!empty}
	onSubmit={() => saveImport(plan)}
	{onClose}
>
	<p>
		{empty ? "There's nothing new in this file." : `${plan.added} added, ${plan.changed} changed.`}
	</p>
	<ul>
		{#each lines as line (line)}
			<li>{line}</li>
		{/each}
	</ul>
	{#if plan.changed}
		<p class="quiet">
			Changed records take the file's text, replacing edits you made here. Nothing is deleted.
		</p>
	{/if}
</FormDialog>

<style>
	ul {
		grid-column: 1 / -1;
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
		margin: 0;
		padding-left: var(--abt-space-5);
		line-height: 1.5;
	}
	.quiet {
		color: var(--abt-muted);
	}
</style>
