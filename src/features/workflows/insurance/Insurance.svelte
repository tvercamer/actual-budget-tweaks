<script lang="ts">
	import { reloadOnOutsideChange } from "@features/core/overlay-page";
	import ConfirmDialog from "@features/workflows/portfolio/components/ConfirmDialog.svelte";
	import NameDialog from "@features/workflows/portfolio/components/NameDialog.svelte";
	import PeopleFilter from "@features/workflows/portfolio/components/PeopleFilter.svelte";
	import {
		portfolio,
		remove as removePerson,
	} from "@features/workflows/portfolio/lib/store.svelte";
	import type { Owner, Profile } from "@features/workflows/portfolio/lib/types";
	import { loadDatePrefs } from "@lib/format/date-format.svelte";
	import { isoDate } from "@lib/format/months";
	import { Plus } from "@lucide/svelte";
	import { onMount, tick } from "svelte";
	import ContactDialog from "./components/ContactDialog.svelte";
	import Contacts from "./components/Contacts.svelte";
	import ImportDialog from "./components/ImportDialog.svelte";
	import PolicyCard from "./components/PolicyCard.svelte";
	import PolicyDialog from "./components/PolicyDialog.svelte";
	import Setup from "./components/Setup.svelte";
	import Summary from "./components/Summary.svelte";
	import TodoDialog from "./components/TodoDialog.svelte";
	import Todos from "./components/Todos.svelte";
	import type { ImportPlan } from "./lib/records";
	import { isDue } from "./lib/reminders";
	import {
		insurance,
		load,
		policiesInView,
		remove,
		reset,
		setOpen,
		type Tab,
	} from "./lib/store.svelte";
	import type { Contact, Policy, Todo } from "./lib/types";

	const TABS: { value: Tab; label: string }[] = [
		{ value: "overview", label: "Overview" },
		{ value: "setup", label: "People & setup" },
	];

	type Dialog =
		| { kind: "policy"; policy?: Policy }
		| { kind: "contact"; contact?: Contact }
		| { kind: "todo"; todo?: Todo }
		| { kind: "name"; of: "owner" | "profile"; item?: Owner | Profile }
		| { kind: "import"; plan: ImportPlan }
		| { kind: "confirm"; title: string; message: string; run: () => Promise<void> };
	let dialog = $state.raw<Dialog | null>(null);
	const close = () => (dialog = null);

	const data = $derived(insurance.data);
	const shown = $derived(policiesInView());
	const due = $derived(data.todos.filter((todo) => isDue(todo, isoDate())));
	const allOpen = $derived(shown.every((policy) => insurance.open.includes(policy.id)));
	const started = $derived(
		data.policies.length > 0 || data.contacts.length > 0 || data.todos.length > 0,
	);

	onMount(() => {
		reset();
		void loadDatePrefs();
		void load();
		return reloadOnOutsideChange(() => void load());
	});

	let body: HTMLDivElement;
	async function goTo(id: string) {
		if (!shown.some((policy) => policy.id === id)) {
			portfolio.view = "all";
		}
		setOpen([id], true);
		await tick();
		const card = body.querySelector<HTMLElement>(`[data-policy="${id}"]`);
		card?.scrollIntoView({ block: "start" });
		card?.querySelector<HTMLElement>("h3 button")?.focus({ preventScroll: true });
	}
	function goToTodo(id: string) {
		const item = body.querySelector<HTMLElement>(`[data-todo="${id}"]`);
		item?.scrollIntoView({ block: "center" });
		item?.querySelector("input")?.focus({ preventScroll: true });
	}
</script>

<div class="ins">
	<header class="abt-controls-quiet">
		<h2>Insurance</h2>
		<div class="abt-seg" role="group" aria-label="Insurance pages">
			{#each TABS as item (item.value)}
				<button
					type="button"
					aria-pressed={insurance.tab === item.value}
					onclick={() => (insurance.tab = item.value)}>{item.label}</button
				>
			{/each}
		</div>
		<div class="actions">
			<PeopleFilter label="Managed by" />
			<button
				type="button"
				class="abt-btn abt-tone-accent"
				disabled={insurance.status !== "ready"}
				onclick={() => (dialog = { kind: "policy" })}><Plus size={14} />Add insurance</button
			>
		</div>
	</header>

	<div class="body" bind:this={body}>
		<div class="content">
			{#if insurance.status === "loading"}
				<span class="abt-skeleton" style:height="84px" aria-label="Loading insurances"></span>
				<span class="abt-skeleton" style:height="240px"></span>
			{:else if insurance.status === "failed"}
				<p class="problem" role="alert">Couldn't read the insurances from this budget.</p>
				<div>
					<button type="button" class="abt-btn" onclick={() => void load()}>Try again</button>
				</div>
			{:else if insurance.tab === "setup"}
				<Setup
					onImport={(plan) => (dialog = { kind: "import", plan })}
					onEdit={(of, item) => (dialog = { kind: "name", of, item })}
					onDelete={(of, item, message) =>
						(dialog = {
							kind: "confirm",
							title: `Delete ${item.name}?`,
							message,
							run: () => removePerson(of, item.id),
						})}
				/>
			{:else if !started}
				<section class="abt-card start">
					<h3>Keep your insurances in one place</h3>
					<p>
						Record what each one covers, what it costs and how to make a claim, so it's here when
						you need it. The records are saved in this budget and sync with it. Anyone who can open
						the budget can see them.
					</p>
					<div class="abt-cluster">
						<button type="button" class="abt-btn" onclick={() => (dialog = { kind: "policy" })}
							>Add an insurance</button
						>
						<button type="button" class="abt-btn" onclick={() => (insurance.tab = "setup")}
							>Import a file</button
						>
					</div>
				</section>
			{:else}
				{#if due.length}
					<div class="due abt-repel">
						<span
							>{due.length === 1
								? "1 item to check is due."
								: `${due.length} items to check are due.`}</span
						>
						<button type="button" class="abt-btn abt-btn--sm" onclick={() => goToTodo(due[0].id)}
							>Show</button
						>
					</div>
				{/if}
				<Contacts
					onEdit={(contact) => (dialog = { kind: "contact", contact })}
					onDelete={(contact) =>
						(dialog = {
							kind: "confirm",
							title: `Delete ${contact.label || contact.value}?`,
							message: "It's removed from this page for everyone who uses the budget.",
							run: () => remove("contact", contact.id),
						})}
				/>
				{#if shown.length}
					<Summary onOpen={(id) => void goTo(id)} />
					<div class="abt-repel">
						<h3>Details</h3>
						<button
							type="button"
							class="abt-btn abt-btn--sm"
							onclick={() =>
								setOpen(
									shown.map((policy) => policy.id),
									!allOpen,
								)}>{allOpen ? "Collapse all" : "Expand all"}</button
						>
					</div>
					{#each shown as policy (policy.id)}
						<div class="policy" data-policy={policy.id}>
							<PolicyCard
								{policy}
								onEdit={() => (dialog = { kind: "policy", policy })}
								onDelete={() =>
									(dialog = {
										kind: "confirm",
										title: `Delete ${policy.name}?`,
										message:
											"Everything recorded about it here is deleted. Your insurance itself, and the linked category, aren't touched.",
										run: () => remove("policy", policy.id),
									})}
							/>
						</div>
					{/each}
				{:else if data.policies.length}
					<p>No insurances are managed by the people you're showing.</p>
				{/if}
				<Todos
					onOpen={(id) => void goTo(id)}
					onEdit={(todo) => (dialog = { kind: "todo", todo })}
					onDelete={(todo) =>
						(dialog = {
							kind: "confirm",
							title: "Delete this item?",
							message: "To keep it as a record, tick it off instead.",
							run: () => remove("todo", todo.id),
						})}
				/>
			{/if}
		</div>
	</div>
</div>

{#if dialog?.kind === "policy"}
	<PolicyDialog policy={dialog.policy} onClose={close} />
{:else if dialog?.kind === "contact"}
	<ContactDialog contact={dialog.contact} onClose={close} />
{:else if dialog?.kind === "todo"}
	<TodoDialog todo={dialog.todo} onClose={close} />
{:else if dialog?.kind === "name"}
	<NameDialog kind={dialog.of} item={dialog.item} onClose={close} />
{:else if dialog?.kind === "import"}
	<ImportDialog plan={dialog.plan} onClose={close} />
{:else if dialog?.kind === "confirm"}
	<ConfirmDialog
		title={dialog.title}
		message={dialog.message}
		onConfirm={dialog.run}
		onClose={close}
	/>
{/if}

<style>
	.ins {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		overflow: hidden;
		/* Transparent so the Background Pattern setting (painted on ancestors) shows through. */
		background: transparent;
		color: var(--color-pageText);
	}
	/* Portfolio's header, so ABT's pages share one. */
	header {
		display: flex;
		flex-wrap: wrap;
		flex-shrink: 0;
		align-items: center;
		gap: var(--abt-space-3) var(--abt-space-5);
		box-sizing: border-box;
		min-height: var(--abt-panel-header-height);
		padding: var(--abt-space-3) var(--abt-page-gutter);
		border-bottom: 1px solid var(--abt-panel-border);
	}
	h2 {
		margin: 0;
		font-size: var(--abt-text-xl);
		font-weight: 600;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abt-space-3);
		margin-left: auto;
	}
	.body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	.content {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-5);
		padding: var(--abt-space-5) var(--abt-page-gutter) var(--abt-space-6);
	}
	.policy {
		scroll-margin-top: var(--abt-space-4);
	}
	p {
		margin: 0;
		line-height: 1.5;
	}
	h3 {
		margin: 0;
		font-size: var(--abt-text-lg);
		font-weight: 600;
	}
	.due {
		padding: var(--abt-space-3) var(--abt-space-4);
		border-radius: var(--abt-radius);
		background: var(--abt-warning-1);
		font-size: var(--abt-text-md);
	}
	.problem {
		color: var(--color-errorText);
	}
	.start {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-4);
		max-width: 560px;
	}
	.start h3 {
		font-size: var(--abt-text-xl);
	}
</style>
