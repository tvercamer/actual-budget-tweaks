<script lang="ts">
	import { downloadText } from "@lib/dom/download";
	import { isoDate } from "@lib/format/months";
	import { Download, Upload } from "@lucide/svelte";
	import { newId } from "@features/workflows/portfolio/lib/store.svelte";
	import { planImport, toFile, type ImportPlan } from "../lib/records";
	import { insurance } from "../lib/store.svelte";

	/** The header's export and import buttons. `onProblem` gets why a chosen file can't be read, or nothing once it can. */
	const {
		onImport,
		onProblem,
	}: { onImport: (plan: ImportPlan) => void; onProblem: (message: string) => void } = $props();

	const data = $derived(insurance.data);
	const empty = $derived(!data.policies.length && !data.contacts.length && !data.todos.length);

	let picker: HTMLInputElement;
	async function readFile() {
		const file = picker.files?.[0];
		onProblem("");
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
			onProblem(`${file.name} isn't an insurance file. Export one to see what it needs.`);
		}
	}
</script>

<button
	type="button"
	class="abt-btn"
	title="A file with every insurance, contact and item to check. It has your policy details in it, so keep it somewhere private."
	disabled={insurance.status !== "ready" || empty}
	onclick={() =>
		downloadText(`insurances-${isoDate()}.json`, toFile($state.snapshot(data)), "application/json")}
	><Upload size={14} />Export</button
>
<button
	type="button"
	class="abt-btn"
	title="You see what an import changes before anything is saved."
	disabled={insurance.status !== "ready"}
	onclick={() => picker.click()}><Download size={14} />Import</button
>
<input
	bind:this={picker}
	type="file"
	accept=".json,application/json"
	hidden
	aria-label="Insurance file to import"
	onchange={() => void readFile()}
/>
