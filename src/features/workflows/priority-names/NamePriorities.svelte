<script lang="ts">
	import Dialog from "@lib/components/Dialog.svelte";
	import Callout from "@lib/components/panel/Callout.svelte";
	import { priorityLabel } from "@lib/actual/templates/constants";
	import { MAX_NAME_LENGTH, MAX_PRIORITY, isPriority } from "@lib/actual/templates/priority-names";
	import { priorityNames, savePriorityNames } from "@lib/actual/templates/priority-names.svelte";
	import { Plus } from "@lucide/svelte";

	const {
		used,
		onClose,
	}: {
		/** The priorities goals are at. */
		used: number[];
		onClose: () => void;
	} = $props();

	interface NameRow {
		priority: number | null;
		name: string;
		/** Added here, so its number can still be chosen. */
		added: boolean;
	}

	// Read once: names changing on another device shouldn't replace what's being typed.
	// svelte-ignore state_referenced_locally
	const rows = $state<NameRow[]>(
		priorityNames.known(used).map((priority) => ({
			priority,
			name: priorityNames.current[priority] ?? "",
			added: false,
		})),
	);
	let saving = $state(false);
	let error = $state<string | null>(null);

	const filled = $derived(rows.filter((row) => row.name.trim()));
	const invalid = $derived(filled.some((row) => !isPriority(row.priority)));
	const twice = $derived(
		filled.find((row, i) => filled.findIndex((other) => other.priority === row.priority) !== i),
	);

	function add() {
		const next = Math.max(0, ...rows.map((row) => row.priority ?? 0)) + 1;
		rows.push({ priority: Math.min(next, MAX_PRIORITY), name: "", added: true });
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (invalid || twice || saving) {
			return;
		}
		saving = true;
		error = null;
		try {
			await savePriorityNames(
				Object.fromEntries(filled.map((row) => [String(row.priority), row.name])),
			);
			onClose();
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
			saving = false;
		}
	}
</script>

<Dialog title="Name priorities" busy={saving} {onClose}>
	<form id="abt-name-priorities" class="abt-dialog__body np" onsubmit={save}>
		{#each rows as row, i (i)}
			<div class="np__row">
				{#if row.added}
					<label class="np__number">
						Priority
						<input
							type="number"
							class="abt-input abt-input--num"
							aria-label="Priority number"
							min="0"
							max={MAX_PRIORITY}
							step="1"
							inputmode="numeric"
							bind:value={row.priority}
						/>
					</label>
				{:else}
					<span class="np__number">{priorityLabel(row.priority)}</span>
				{/if}
				<input
					type="text"
					class="abt-input np__name"
					aria-label="Name of priority {row.priority ?? ''}"
					placeholder="No name"
					maxlength={MAX_NAME_LENGTH}
					autocomplete="off"
					bind:value={row.name}
				/>
			</div>
		{/each}
		<button type="button" class="abt-btn abt-btn--ghost np__add" onclick={add}>
			<Plus size={14} /> Add priority
		</button>
		{#if invalid}
			<Callout tone="warning">A priority is a whole number from 0 to {MAX_PRIORITY}.</Callout>
		{:else if twice}
			<Callout tone="warning">Priority {twice.priority} is listed twice.</Callout>
		{/if}
		<p class="np__note">Lower numbers are funded first. Names don't change the order.</p>
		{#if error}
			<Callout tone="negative">{error}</Callout>
		{/if}
	</form>
	{#snippet footer()}
		<button type="button" class="abt-btn" disabled={saving} onclick={onClose}>Cancel</button>
		<button
			type="submit"
			form="abt-name-priorities"
			class="abt-btn abt-tone-accent"
			disabled={invalid || !!twice || saving}>Save</button
		>
	{/snippet}
</Dialog>

<style>
	.np {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-3);
		font-size: var(--abt-text-base);
	}
	.np__row {
		display: flex;
		align-items: center;
		gap: var(--abt-space-4);
	}
	.np__number {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: space-between;
		gap: var(--abt-space-2);
		width: 110px;
		font-variant-numeric: tabular-nums;
	}
	.np__number .abt-input {
		width: 48px;
	}
	.np__name {
		flex: 1;
	}
	.np__add {
		align-self: flex-start;
	}
	.np__note {
		margin: 0;
		font-size: var(--abt-text-sm);
		color: var(--abt-muted);
	}
</style>
