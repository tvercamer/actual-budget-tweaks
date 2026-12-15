<script lang="ts">
	import Field from "@features/workflows/portfolio/components/Field.svelte";
	import FormDialog from "@features/workflows/portfolio/components/FormDialog.svelte";
	import { newId } from "@features/workflows/portfolio/lib/store.svelte";
	import { save } from "../lib/store.svelte";
	import type { Contact } from "../lib/types";

	const { contact, onClose }: { contact?: Contact; onClose: () => void } = $props();

	// svelte-ignore state_referenced_locally
	const draft = $state<Contact>(
		contact
			? { ...contact }
			: { id: newId(), label: "", value: "", note: "", createdAt: Date.now() },
	);
</script>

<FormDialog
	title={contact ? "Edit contact" : "Add contact"}
	valid={!!draft.label.trim() && !!draft.value.trim()}
	onSubmit={() =>
		save("contact", {
			...$state.snapshot(draft),
			label: draft.label.trim(),
			value: draft.value.trim(),
			note: draft.note.trim(),
		})}
	{onClose}
>
	<Field label="When or who" wide>
		<input class="abt-input" bind:value={draft.label} placeholder="Accident or breakdown (24/7)" />
	</Field>
	<Field label="Phone number, email address or website" wide>
		<input class="abt-input" bind:value={draft.value} />
	</Field>
	<Field label="Note (optional)" wide>
		<input class="abt-input" bind:value={draft.note} placeholder="Choose option 2" />
	</Field>
</FormDialog>
