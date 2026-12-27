<script lang="ts">
	import { reloadOnOutsideChange } from "@features/core/overlay-page";
	import ConfirmDialog from "@features/workflows/portfolio/components/ConfirmDialog.svelte";
	import { onImported } from "@lib/actual/actual-api";
	import Picker from "@lib/components/Picker.svelte";
	import { fmtMoney } from "@lib/format/currency";
	import { loadDatePrefs } from "@lib/format/date-format.svelte";
	import { createLogger } from "@lib/logger";
	import { Plus } from "@lucide/svelte";
	import { onMount } from "svelte";
	import ClaimDialog from "./components/ClaimDialog.svelte";
	import ClaimRow from "./components/ClaimRow.svelte";
	import QuestionCard from "./components/QuestionCard.svelte";
	import SettleDialog from "./components/SettleDialog.svelte";
	import ShareDialog from "./components/ShareDialog.svelte";
	import { openByPerson, type ClaimState } from "./lib/settle";
	import {
		countPayment,
		ignorePayment,
		load,
		reimbursements,
		removeClaim,
		reset,
		setCategory,
		setPayeeOf,
		setSettled,
	} from "./lib/store.svelte";

	const log = createLogger("reimbursements");

	type Dialog = { kind: "add" } | { kind: "edit" | "settle" | "delete"; state: ClaimState };
	let dialog = $state.raw<Dialog | null>(null);
	const close = () => (dialog = null);

	const current = $derived(reimbursements.current);
	const people = $derived(openByPerson(current.claims));
	const total = $derived(people.reduce((sum, { remaining }) => sum + remaining, 0));
	const closed = $derived(
		current.claims
			.filter((state) => state.closed)
			.sort((a, b) => b.closed.localeCompare(a.closed) || b.claim.createdAt - a.claim.createdAt),
	);
	const FIRST = 10;
	let showAll = $state(false);
	const payees = $derived([{ id: "payees", items: current.payees }]);

	let busy = $state(false);
	let problem = $state("");
	async function run(action: () => Promise<void>) {
		if (busy) {
			return;
		}
		busy = true;
		problem = "";
		try {
			await action();
		} catch (err) {
			log.error("failed to save", err);
			problem = "Couldn't save that to the budget. Try again.";
		} finally {
			busy = false;
		}
	}

	onMount(() => {
		reset();
		void loadDatePrefs();
		void load();
		const stopImports = onImported(() => void load());
		const stopReload = reloadOnOutsideChange(() => void load());
		return () => {
			stopImports();
			stopReload();
		};
	});
</script>

{#snippet row(state: ClaimState)}
	<ClaimRow
		{state}
		onSettle={() => (dialog = { kind: "settle", state })}
		onReopen={() => void run(() => setSettled(state.claim, ""))}
		onEdit={() => (dialog = { kind: "edit", state })}
		onDelete={() => (dialog = { kind: "delete", state })}
		onIgnore={(id) => void run(() => ignorePayment(id))}
		onCategory={(id, category) => void run(() => setCategory(id, category))}
	/>
{/snippet}

<div class="rb">
	<header class="abt-controls-quiet">
		<h2>Reimbursements</h2>
		<button
			type="button"
			class="abt-btn abt-tone-accent add"
			disabled={reimbursements.status !== "ready"}
			onclick={() => (dialog = { kind: "add" })}><Plus size={14} />Add</button
		>
	</header>

	<div class="body">
		<div class="content">
			{#if problem}
				<p class="problem" role="alert">{problem}</p>
			{/if}
			{#if reimbursements.status === "loading"}
				<span class="abt-skeleton" style:height="60px" aria-label="Loading reimbursements"></span>
				<span class="abt-skeleton" style:height="160px"></span>
			{:else if reimbursements.status === "failed"}
				<p class="problem" role="alert">Couldn't read the reimbursements from this budget.</p>
				<div>
					<button type="button" class="abt-btn" onclick={() => void load()}>Try again</button>
				</div>
			{:else if !current.claims.length}
				<section class="abt-card start">
					<h3>Keep track of who owes you money</h3>
					<p>
						Paid for dinner with friends, or for something at work? Record who owes you what. When
						they pay, it closes by itself.
					</p>
					<p>
						You can also start from an expense: select it in an account, then choose Reimbursement.
						On a phone, open the expense.
					</p>
					<div>
						<button type="button" class="abt-btn" onclick={() => (dialog = { kind: "add" })}
							>Add a reimbursement</button
						>
					</div>
				</section>
			{:else}
				{#each current.questions as question (question.payment.id)}
					<QuestionCard
						{question}
						{busy}
						onYes={(always) =>
							void run(() => countPayment(question.payment, question.claims, always))}
						onNo={() => void run(() => ignorePayment(question.payment.id))}
					/>
				{/each}

				<div class="total">
					<span class="abt-privacy-number">{fmtMoney(total)}</span>
					<span class="muted"
						>{people.length
							? `still to come back from ${people.length === 1 ? "1 person" : `${people.length} people`}`
							: "to come back. Everyone paid."}</span
					>
				</div>

				{#each people as person (person.id)}
					<section class="abt-card" aria-label={person.name}>
						<div class="abt-repel">
							<h3>{person.name}</h3>
							<strong class="abt-privacy-number">{fmtMoney(person.remaining)}</strong>
						</div>
						{#if person.lost}
							<div class="lost">
								<span
									>This payee was merged or deleted, so payments aren't recognized. Who is it now?</span
								>
								<span class="pick">
									<Picker
										sections={payees}
										value={null}
										label="Payee for {person.name}"
										placeholder="Choose a payee"
										searchLabel="Search payees"
										noun="payees"
										disabled={busy}
										attention
										onPick={(id) => id && void run(() => setPayeeOf(person.id, id))}
									/>
								</span>
							</div>
						{/if}
						<ul>
							{#each person.claims as state (state.claim.id)}{@render row(state)}{/each}
						</ul>
					</section>
				{/each}

				{#if closed.length}
					<section class="abt-card" aria-label="Paid back">
						<h3>Paid back</h3>
						<ul>
							{#each showAll ? closed : closed.slice(0, FIRST) as state (state.claim.id)}
								{@render row(state)}
							{/each}
						</ul>
						{#if closed.length > FIRST && !showAll}
							<button type="button" class="abt-btn abt-btn--sm" onclick={() => (showAll = true)}
								>Show all {closed.length}</button
							>
						{/if}
					</section>
				{/if}
			{/if}
		</div>
	</div>
</div>

{#if dialog?.kind === "add"}
	<ShareDialog onClose={close} />
{:else if dialog?.kind === "edit"}
	<ClaimDialog state={dialog.state} onClose={close} />
{:else if dialog?.kind === "settle"}
	<SettleDialog state={dialog.state} onClose={close} />
{:else if dialog?.kind === "delete"}
	{@const { claim, personName } = dialog.state}
	<ConfirmDialog
		title="Delete this reimbursement?"
		message="{personName} no longer owes you for {claim.description ||
			'this expense'}. Your transactions aren't changed."
		onConfirm={() => removeClaim(claim.id)}
		onClose={close}
	/>
{/if}

<style>
	.rb {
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
	.add {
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
		max-width: 820px;
		padding: var(--abt-space-5) var(--abt-page-gutter)
			calc(var(--abt-space-6) + var(--abt-page-bottom));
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
	ul {
		margin: var(--abt-space-3) 0 0;
		padding: 0;
		list-style: none;
	}
	.total {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--abt-space-3);
		font-size: 22px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.muted {
		font-size: var(--abt-text-base);
		font-weight: 400;
		color: var(--abt-muted);
	}
	.lost {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--abt-space-3);
		margin-top: var(--abt-space-3);
		padding: var(--abt-space-3) var(--abt-space-4);
		border-radius: var(--abt-radius);
		background: var(--abt-warning-1);
		font-size: var(--abt-text-md);
	}
	.pick {
		flex: 0 1 220px;
		min-width: 0;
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
