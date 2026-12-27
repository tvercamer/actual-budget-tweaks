<script lang="ts">
	import { reimbursements } from "../lib/store.svelte";

	/** The budget's payees, as suggestions for an input with this `list`. */
	const { id }: { id: string } = $props();
</script>

<datalist {id}>
	{#each reimbursements.current.payees as payee (payee.id)}<option value={payee.name}
		></option>{/each}
</datalist>
