<script lang="ts">
	import { HandCoins } from "@lucide/svelte";

	const { phone, onOpen }: { phone: boolean; onOpen: () => void } = $props();
</script>

<button
	type="button"
	class="abt-btn {phone ? '' : 'abt-btn--sm abt-btn--ghost'}"
	title="Ask someone to pay this back"
	onclick={onOpen}
>
	<HandCoins size={15} strokeWidth={1.75} />
	<span>Reimbursement</span>
</button>
