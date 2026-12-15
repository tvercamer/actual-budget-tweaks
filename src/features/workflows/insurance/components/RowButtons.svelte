<script lang="ts">
	import { Pencil, Trash2 } from "@lucide/svelte";

	const { name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void } =
		$props();
</script>

<span>
	<button
		type="button"
		class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
		aria-label="Edit {name}"
		title="Edit"
		onclick={onEdit}><Pencil size={14} /></button
	>
	<button
		type="button"
		class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
		aria-label="Delete {name}"
		title="Delete"
		onclick={onDelete}><Trash2 size={14} /></button
	>
</span>

<style>
	span {
		display: flex;
		flex-shrink: 0;
	}
</style>
