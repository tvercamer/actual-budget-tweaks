<script lang="ts">
	import { Globe, Info, Mail, Phone, type LucideIcon } from "@lucide/svelte";
	import { insurance } from "../lib/store.svelte";
	import { contactLink, plainText, type ContactLink } from "../lib/text";
	import type { Contact } from "../lib/types";
	import Rich from "./Rich.svelte";
	import RowButtons from "./RowButtons.svelte";

	const {
		onEdit,
		onDelete,
	}: { onEdit: (contact?: Contact) => void; onDelete: (contact: Contact) => void } = $props();

	const TYPES: Record<ContactLink["type"], { label: string; icon: LucideIcon }> = {
		phone: { label: "Phone", icon: Phone },
		email: { label: "Email", icon: Mail },
		website: { label: "Website", icon: Globe },
	};
</script>

<section class="abt-card abt-stack abt-gap-4" aria-label="When something happens">
	<div class="abt-repel">
		<h3>When something happens</h3>
		<button type="button" class="abt-btn abt-btn--sm" onclick={() => onEdit()}>Add contact</button>
	</div>
	{#if insurance.data.contacts.length}
		<ul>
			{#each insurance.data.contacts as contact (contact.id)}
				{@const link = contactLink(contact)}
				{@const type = link && TYPES[link.type]}
				{@const Icon = type?.icon ?? Info}
				<li class:opens={link}>
					<div class="top">
						<span class="type"><Icon size={14} />{type?.label ?? "Info"}</span>
						<RowButtons
							name={contact.label || contact.value}
							onEdit={() => onEdit(contact)}
							onDelete={() => onDelete(contact)}
						/>
					</div>
					<span class="label">{contact.label}</span>
					<span class="value" class:number={link?.type === "phone"}>
						{#if link}
							<a
								href={link.href}
								target={link.type === "website" ? "_blank" : undefined}
								rel="noopener noreferrer">{plainText(contact.value) || contact.label}</a
							>
						{:else}
							<Rich text={contact.value} />
						{/if}
					</span>
					{#if contact.note}<span class="note"><Rich text={contact.note} /></span>{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="note">Add the numbers to call after an accident, a break-in or damage.</p>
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
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
		gap: var(--abt-space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-1);
		min-width: 0;
		padding: var(--abt-space-3) var(--abt-space-4) var(--abt-space-4);
		border: 1px solid var(--abt-line);
		border-radius: var(--abt-radius);
		background: var(--abt-ink-1);
		overflow-wrap: anywhere;
	}
	li.opens:hover {
		background: var(--abt-ink-2);
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: var(--abt-space-2);
	}
	.type {
		display: inline-flex;
		align-items: center;
		gap: var(--abt-space-2);
		padding: var(--abt-space-1) var(--abt-space-3);
		border-radius: var(--abt-radius-pill);
		background: var(--abt-ink-2);
		font-size: var(--abt-text-sm);
		font-weight: 500;
	}
	.label {
		font-size: var(--abt-text-base);
		font-weight: 500;
	}
	.value {
		font-size: var(--abt-text-lg);
		font-weight: 600;
	}
	.value.number {
		font-size: var(--abt-text-xl);
		font-variant-numeric: tabular-nums;
	}
	.value a {
		color: var(--abt-accent-text);
		text-decoration: none;
	}
	li.opens:hover .value a {
		text-decoration: underline;
	}
	/* The whole tile opens the contact; its buttons and the note's own links sit above that. */
	.value a::after {
		content: "";
		position: absolute;
		inset: 0;
		border-radius: var(--abt-radius);
	}
	.value a:focus-visible {
		outline: none;
	}
	.value a:focus-visible::after {
		outline: 2px solid var(--abt-accent);
	}
	.top :global(button),
	.note :global(a) {
		position: relative;
		z-index: 1;
	}
	.note {
		font-size: var(--abt-text-base);
		line-height: 1.5;
		color: var(--abt-muted);
	}
</style>
