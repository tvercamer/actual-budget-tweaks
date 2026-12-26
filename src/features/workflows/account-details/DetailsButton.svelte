<script lang="ts">
	import { CreditCard } from "@lucide/svelte";

	const { iconOnly, onOpen }: { iconOnly: boolean; onOpen: () => void } = $props();
</script>

<button
	type="button"
	class="abt-btn abt-btn--ghost {iconOnly ? 'abt-btn--icon' : 'abt-btn--sm'}"
	title="Bank, account number and cards"
	aria-label="Account details"
	onclick={onOpen}
>
	<CreditCard size={iconOnly ? 20 : 15} strokeWidth={1.5} />
	{#if !iconOnly}<span>Details</span>{/if}
</button>
