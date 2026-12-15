<script lang="ts">
	import { downloadText } from "@lib/dom/download";
	import { isoDate } from "@lib/format/months";
	import People, {
		type PeopleActions,
	} from "@features/workflows/portfolio/components/People.svelte";
	import { newId } from "@features/workflows/portfolio/lib/store.svelte";
	import { planImport, toFile, type ImportPlan } from "../lib/records";
	import { insurance } from "../lib/store.svelte";

	const { onImport, ...people }: PeopleActions & { onImport: (plan: ImportPlan) => void } =
		$props();

	const data = $derived(insurance.data);
	const empty = $derived(!data.policies.length && !data.contacts.length && !data.todos.length);

	let picker: HTMLInputElement;
	let unreadable = $state("");
	async function readFile() {
		const file = picker.files?.[0];
		unreadable = "";
		if (!file) {
			return;
		}
		const plan = await file.text().then(
			(text) => planImport(text, $state.snapshot(data), { newId, now: Date.now() }),
			() => null,
		);
		// Emptied, so choosing the corrected file again counts as a change.
		picker.value = "";
		if (plan) {
			onImport(plan);
		} else {
			unreadable = file.name;
		}
	}
</script>

<div class="setup">
	<People {...people} />
	<section class="abt-card abt-stack abt-gap-4">
		<h3>Export and import</h3>
		<p>
			A file with every insurance, contact and item to check, as a copy or to edit elsewhere. It has
			your policy details in it, so keep it somewhere private. You see what an import changes before
			anything is saved.
		</p>
		<div class="abt-cluster">
			<button
				type="button"
				class="abt-btn abt-btn--sm"
				disabled={empty}
				onclick={() =>
					downloadText(
						`insurances-${isoDate()}.json`,
						toFile($state.snapshot(data)),
						"application/json",
					)}>Export</button
			>
			<button type="button" class="abt-btn abt-btn--sm" onclick={() => picker.click()}
				>Import…</button
			>
			<input
				bind:this={picker}
				type="file"
				accept=".json,application/json"
				hidden
				aria-label="Insurance file to import"
				onchange={() => void readFile()}
			/>
		</div>
		{#if unreadable}
			<p class="problem" role="alert">
				{unreadable} isn't an insurance file. Export one to see what it needs.
			</p>
		{/if}
	</section>
</div>

<style>
	.setup {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
		align-items: start;
		gap: var(--abt-space-5);
	}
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
	.problem {
		color: var(--color-errorText);
	}
</style>
