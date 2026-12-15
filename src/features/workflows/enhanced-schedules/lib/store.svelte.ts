import { query, send } from "@lib/actual/actual-api";
import type { PickerGroup } from "@lib/components/CategoryPicker.svelte";
import { loadCurrency } from "@lib/format/currency";
import { isoDate } from "@lib/format/months";
import { createLogger } from "@lib/logger";
import type {
	Account,
	Category,
	CategoryGroup,
	Payee,
	Rule,
	Schedule,
} from "@lib/types/actual-schema";
import { newId } from "@features/workflows/portfolio/lib/store.svelte";
import { changesFor, planJson, planKey, readPlans, scheduleNames, type Changes } from "./plans";
import type { Entry, Plan } from "./types";

const log = createLogger("enhanced-schedules");

export const planned = $state({
	plans: [] as Plan[],
	/** Actual's schedules, without the deleted ones. */
	schedules: [] as Schedule[],
	accounts: [] as Account[],
	payees: [] as Payee[],
	groups: [] as PickerGroup[],
	status: "loading" as "loading" | "ready" | "failed",
	/** How far a save has got, while one is running. */
	progress: null as { done: number; total: number } | null,
});

// Bumped by each write, so a read that started before it can't put the old plans back.
let writes = 0;

const live = () => new Set(planned.schedules.map((schedule) => schedule.id));

export async function load(): Promise<void> {
	try {
		await loadCurrency();
		let started: number;
		do {
			started = writes;
			const [prefs, schedules, accounts, payees, groups, categories] = await Promise.all([
				send<Record<string, string | null | undefined>>("preferences/get"),
				query("schedules"),
				query("accounts"),
				query("payees"),
				query<(CategoryGroup & { hidden?: boolean })[]>("category_groups"),
				query("categories"),
			]);
			if (started === writes) {
				planned.plans = readPlans(prefs);
				planned.schedules = schedules.filter((schedule) => !schedule.tombstone);
				planned.accounts = accounts.filter((account) => !account.tombstone);
				planned.payees = payees
					.filter((payee) => !payee.tombstone && !payee.transfer_acct && payee.name)
					.sort((a, b) => a.name.localeCompare(b.name));
				planned.groups = toGroups(groups, categories);
			}
		} while (started !== writes);
		planned.status = "ready";
	} catch (err) {
		log.error("failed to load", err);
		if (planned.status === "loading") {
			planned.status = "failed";
		}
	}
}

function toGroups(
	groups: (CategoryGroup & { hidden?: boolean })[],
	categories: Category[],
): PickerGroup[] {
	const bySort = (a: { sort_order?: number }, b: { sort_order?: number }) =>
		(a.sort_order ?? 0) - (b.sort_order ?? 0);
	return groups
		.filter((group) => !group.tombstone && !group.hidden)
		.sort(bySort)
		.map(({ id, name }) => ({
			id,
			name,
			categories: categories
				.filter((category) => category.group === id && !category.tombstone && !category.hidden)
				.sort(bySort)
				.map((category) => ({ id: category.id, name: category.name })),
		}))
		.filter((group) => group.categories.length);
}

/** Starts from nothing, so a page opened on another budget never shows the last one's plans. */
export function reset(): void {
	planned.plans = [];
	planned.schedules = [];
	planned.status = "loading";
}

async function write(id: string, plan: Plan | null): Promise<void> {
	writes++;
	// Actual can't delete a preference row, so a removed plan is an empty one.
	await send("preferences/save", { id: planKey(id), value: plan && planJson(plan) });
	writes++;
}

const conditionsFor = (plan: Plan, { date, amount }: Entry) => [
	...(plan.payeeId ? [{ op: "is", field: "payee", value: plan.payeeId }] : []),
	{ op: "is", field: "account", value: plan.accountId },
	{ op: "isapprox", field: "date", value: date },
	{ op: plan.approximate ? "isapprox" : "is", field: "amount", value: amount },
];

/** A schedule's category is an action on its rule, which Actual's own schedule form can't set. */
async function writeRule(plan: Plan, entry: Entry): Promise<void> {
	const [schedule] = await query("schedules", { filter: { id: entry.scheduleId } });
	const rule = schedule?.rule ? await send<Rule | null>("rule-get", { id: schedule.rule }) : null;
	if (!rule) {
		throw new Error(`No rule for schedule ${entry.scheduleId}`);
	}
	const actions = (rule.actions ?? []).filter(
		(action) =>
			!(action.op === "set" && (action.field === "category" || action.field === "amount")),
	);
	if (plan.categoryId) {
		actions.push({ op: "set", field: "category", value: plan.categoryId });
	}
	const result = await send<{ error?: unknown } | null>("rule-update", {
		...rule,
		conditions: conditionsFor(plan, entry),
		actions,
	});
	if (result?.error) {
		throw new Error(`Actual refused the rule: ${JSON.stringify(result.error)}`);
	}
}

export const previewChanges = (next: Plan, saved: Plan | null): Changes =>
	changesFor(next, saved, { today: isoDate(), live: live(), newId });

/** Saves the plan and brings its schedules in Actual in line. Only ever called from something the user did. */
export async function savePlan(next: Plan): Promise<void> {
	const saved = planned.plans.find((plan) => plan.id === next.id) ?? null;
	const { create, update, remove, entries } = previewChanges(next, saved);
	const plan = { ...next, entries };
	const names = scheduleNames(plan, entries);
	planned.progress = { done: 0, total: create.length + update.length + remove.length };
	const each = async (items: Entry[], run: (entry: Entry) => Promise<unknown>) => {
		for (const entry of items) {
			await run(entry);
			planned.progress!.done++;
		}
	};
	try {
		// The plan knows its schedules before they're made, so one that's cut short can be finished
		// by importing again instead of leaving schedules behind.
		await write(plan.id, { ...plan, entries: [...entries, ...remove] });
		await each(remove, ({ scheduleId }) => send("schedule/delete", { id: scheduleId }));
		await each(update, async (entry) => {
			await send("schedule/update", {
				schedule: {
					id: entry.scheduleId,
					name: names.get(entry.scheduleId),
					posts_transaction: plan.post,
				},
			});
			await writeRule(plan, entry);
		});
		await each(create, async (entry) => {
			await send("schedule/create", {
				schedule: {
					id: entry.scheduleId,
					name: names.get(entry.scheduleId),
					posts_transaction: plan.post,
				},
				conditions: conditionsFor(plan, entry),
			});
			if (plan.categoryId) {
				await writeRule(plan, entry);
			}
		});
		await write(plan.id, plan);
	} finally {
		planned.progress = null;
		await load();
	}
}

/** Its schedules that haven't been paid yet. */
export function openEntries(plan: Plan): Entry[] {
	const open = new Set(
		planned.schedules.filter((schedule) => !schedule.completed).map((schedule) => schedule.id),
	);
	const today = isoDate();
	return plan.entries.filter((entry) => entry.date >= today && open.has(entry.scheduleId));
}

/** Deletes the plan and its upcoming schedules. Transactions and past schedules stay. */
export async function removePlan(plan: Plan): Promise<void> {
	try {
		for (const { scheduleId } of openEntries(plan)) {
			await send("schedule/delete", { id: scheduleId });
		}
		await write(plan.id, null);
	} finally {
		await load();
	}
}
