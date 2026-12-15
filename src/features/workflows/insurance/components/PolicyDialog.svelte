<script lang="ts">
	import CategoryPicker, { type PickerGroup } from "@lib/components/CategoryPicker.svelte";
	import { decimalMark } from "@lib/format/currency";
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import { parseDecimal, toInput } from "@features/workflows/portfolio/lib/numbers";
	import { newId, portfolio } from "@features/workflows/portfolio/lib/store.svelte";
	import { FREQUENCIES, KINDS } from "../lib/labels";
	import { insurance, save } from "../lib/store.svelte";
	import { coversFromLines, coversToLines, fromLines, toLines } from "../lib/text";
	import type { Policy } from "../lib/types";

	const { policy, onClose }: { policy?: Policy; onClose: () => void } = $props();

	// A copy to edit; the dialog is mounted anew for each policy.
	// svelte-ignore state_referenced_locally
	const draft = $state<Policy>(
		policy
			? $state.snapshot(policy)
			: {
					id: newId(),
					name: "",
					kind: "home",
					insurer: "",
					number: "",
					details: "",
					managerIds: [],
					categoryId: null,
					premium: 0,
					approximate: false,
					frequency: "yearly",
					paymentDate: "",
					notice: "",
					covered: [],
					examples: [],
					excluded: [],
					tips: [],
					claimSteps: [],
					createdAt: Date.now(),
				},
	);
	let premium = $state(draft.premium ? toInput(draft.premium, decimalMark()) : "");
	const amount = $derived(premium.trim() ? parseDecimal(premium, decimalMark()) : 0);

	let covered = $state(coversToLines(draft.covered));
	const lists = $state({
		examples: toLines(draft.examples),
		excluded: toLines(draft.excluded),
		tips: toLines(draft.tips),
		claimSteps: toLines(draft.claimSteps),
	});
	const LISTS = [
		["examples", "Examples of when to use it"],
		["excluded", "Not covered"],
		["tips", "Good to know"],
		["claimSteps", "How to make a claim, step by step"],
	] as const;

	const groups = $derived.by(() => {
		const found = new Map<string, PickerGroup>();
		for (const { id, name, group, groupName, hidden } of insurance.categories) {
			// A hidden category is only offered where it's already the choice.
			if (hidden && id !== draft.categoryId) {
				continue;
			}
			const entry = found.get(group) ?? { id: group, name: groupName, categories: [] };
			entry.categories.push({ id, name });
			found.set(group, entry);
		}
		return [...found.values()];
	});

	const submit = () =>
		save("policy", {
			...$state.snapshot(draft),
			name: draft.name.trim(),
			premium: amount ?? 0,
			covered: coversFromLines(covered),
			examples: fromLines(lists.examples),
			excluded: fromLines(lists.excluded),
			tips: fromLines(lists.tips),
			claimSteps: fromLines(lists.claimSteps),
		});
</script>

<FormDialog
	title={policy ? "Edit insurance" : "Add insurance"}
	valid={!!draft.name.trim() && amount !== null}
	onSubmit={submit}
	{onClose}
>
	<Field label="Name">
		<input class="abt-input" bind:value={draft.name} placeholder="Home insurance" />
	</Field>
	<Field label="Type">
		<select class="abt-input" bind:value={draft.kind}>
			{#each Object.entries(KINDS) as [kind, { label }] (kind)}
				<option value={kind}>{label}</option>
			{/each}
		</select>
	</Field>
	<Field label="Insurer (optional)">
		<input class="abt-input" bind:value={draft.insurer} />
	</Field>
	<Field label="Policy number (optional)">
		<input class="abt-input" bind:value={draft.number} />
	</Field>
	<Field label="What it insures (optional)" wide>
		<input
			class="abt-input"
			bind:value={draft.details}
			placeholder="The address, the car, who's insured"
		/>
	</Field>

	<Field label="Premium per payment" error={amount === null ? "That isn't an amount." : null}>
		<input class="abt-input abt-input--num" inputmode="decimal" bind:value={premium} />
	</Field>
	<Field label="Paid">
		<select class="abt-input" bind:value={draft.frequency}>
			{#each Object.entries(FREQUENCIES) as [frequency, { label }] (frequency)}
				<option value={frequency}>{label}</option>
			{/each}
		</select>
	</Field>
	<Field label="A payment date (optional)" hint="Any one; the next is worked out from it.">
		<input class="abt-input" type="date" bind:value={draft.paymentDate} />
	</Field>
	<div class="group">
		<span class="label">Budget category</span>
		<CategoryPicker
			{groups}
			value={draft.categoryId}
			label="Budget category"
			placeholder={draft.categoryId ? "Category not found" : "Not linked"}
			clearLabel="Not linked"
			onPick={(id) => (draft.categoryId = id)}
		/>
		<span class="hint">To compare with what you spent. It's never changed.</span>
	</div>
	<label class="check wide">
		<input type="checkbox" bind:checked={draft.approximate} />
		The premium is an estimate
	</label>

	{#if portfolio.data.owners.length}
		<fieldset class="group wide">
			<legend class="label">Managed by</legend>
			<div class="abt-cluster abt-gap-5">
				{#each portfolio.data.owners as owner (owner.id)}
					<label class="check">
						<input type="checkbox" value={owner.id} bind:group={draft.managerIds} />
						{owner.name}
					</label>
				{/each}
			</div>
		</fieldset>
	{/if}

	<p class="hint">
		Everything below is optional. Put each item on its own line. You can write **bold** and
		[links](https://example.com).
	</p>
	<Field label="Most important condition" wide>
		<textarea class="abt-input" rows="2" bind:value={draft.notice}></textarea>
	</Field>
	<Field label="Covered" hint="Start a line with a name and a colon to set it apart." wide>
		<textarea
			class="abt-input"
			rows="5"
			bind:value={covered}
			placeholder="Theft: your belongings, also after a break-in"></textarea>
	</Field>
	{#each LISTS as [key, label] (key)}
		<Field {label} wide>
			<textarea class="abt-input" rows="4" bind:value={lists[key]}></textarea>
		</Field>
	{/each}
</FormDialog>

<style>
	/* An input's height is for one line. */
	textarea.abt-input {
		height: auto;
		padding: var(--abt-space-3);
		line-height: 1.5;
		resize: vertical;
	}
	.group {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.wide {
		grid-column: 1 / -1;
	}
	.label {
		padding: 0;
		font-size: var(--abt-text-sm);
		font-weight: 500;
		color: var(--abt-muted);
	}
	legend.label {
		padding-bottom: var(--abt-space-2);
	}
	.hint {
		font-size: var(--abt-text-sm);
		color: var(--abt-muted);
	}
	.check {
		display: flex;
		align-items: center;
		gap: var(--abt-space-3);
	}
	input[type="checkbox"] {
		margin: 0;
		accent-color: var(--abt-accent);
	}
</style>
