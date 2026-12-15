<script lang="ts">
	import { GripVertical } from "@lucide/svelte";
	import type { Reorder } from "../lib/reorder.svelte";

	/** What a row is dragged by. */
	const { reorder, id, label }: { reorder: Reorder; id: string; label: string } = $props();
</script>

<button
	type="button"
	class="abt-btn abt-btn--sm abt-btn--icon abt-btn--ghost"
	draggable="true"
	data-handle={id}
	title="Drag, or use the arrow keys"
	aria-label="Move {label}"
	ondragstart={(e) => reorder.start(e, id)}
	ondragend={() => reorder.end()}
	onkeydown={(e) => void reorder.key(e, id)}><GripVertical size={14} /></button
>

<style>
	button {
		flex-shrink: 0;
		color: var(--abt-muted);
		cursor: grab;
	}
</style>
