<script lang="ts">
	import { insurance } from "../lib/store.svelte";
	import { phoneLink } from "../lib/text";
	import type { Contact } from "../lib/types";
	import Rich from "./Rich.svelte";
	import RowButtons from "./RowButtons.svelte";

	const {
		onEdit,
		onDelete,
	}: { onEdit: (contact?: Contact) => void; onDelete: (contact: Contact) => void } = $props();
</script>

<section class="abt-card abt-stack abt-gap-4" aria-label="When something happens">
	<div class="abt-repel">
		<h3>When something happens</h3>
		<button type="button" class="abt-btn abt-btn--sm" onclick={() => onEdit()}>Add contact</button>
	</div>
	{#if insurance.data.contacts.length}
		<ul>
			{#each insurance.data.contacts as contact (contact.id)}
				{@const phone = phoneLink(contact.value)}
				<li>
					<div class="text">
						<span class="quiet">{contact.label}</span>
						<span class="value">
							{#if phone}<a href={phone}>{contact.value}</a>{:else}<Rich
									text={contact.value}
								/>{/if}
						</span>
						{#if contact.note}<span class="quiet"><Rich text={contact.note} /></span>{/if}
					</div>
					<RowButtons
						name={contact.label}
						onEdit={() => onEdit(contact)}
						onDelete={() => onDelete(contact)}
					/>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="quiet">Add the numbers to call after an accident, a break-in or damage.</p>
	{/if}
</section>

<style>
	h3,
	p {
		margin: 0;
	}
	h3 {
		font-size: var(--abt-text-lg);
		font-weight: 600;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
		gap: var(--abt-space-5);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: var(--abt-space-3);
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-1);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.value {
		font-size: var(--abt-text-xl);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.value a {
		color: inherit;
		text-decoration: none;
	}
	.value a:hover {
		text-decoration: underline;
	}
	.quiet {
		font-size: var(--abt-text-base);
		line-height: 1.5;
		color: var(--abt-muted);
	}
</style>
