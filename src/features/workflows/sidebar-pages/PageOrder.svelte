<script lang="ts">
	import OrderedList from "@features/workflows/portfolio/components/OrderedList.svelte";
	import { sidebarPages } from "./pages.svelte";
	import { savePageOrder } from "./saved-order.svelte";

	/** The sidebar's pages, to put in order. */
	const _: { ctx?: unknown } = $props();

	const pages = sidebarPages();
	const items = $derived(pages.current.map((page) => ({ ...page, id: page.page })));
</script>

<OrderedList {items} label={(item) => item.label} onOrder={savePageOrder}>
	{#snippet row(item)}
		<span class="icon"><item.icon size={15} strokeWidth={1.5} /></span>
		{item.label}
	{/snippet}
</OrderedList>

<style>
	.icon {
		display: inline-flex;
		flex-shrink: 0;
		margin: 0 var(--abt-space-2) 0 var(--abt-space-1);
		color: var(--abt-muted);
	}
</style>
