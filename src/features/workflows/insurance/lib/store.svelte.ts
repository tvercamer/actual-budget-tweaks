import { calculate, query, send } from "@lib/actual/actual-api";
import { loadCurrency } from "@lib/format/currency";
import { isoDate } from "@lib/format/months";
import { lastShown, rememberShown } from "@lib/last-shown";
import { numberPrefs } from "@lib/format/number-format.svelte";
import { createLogger } from "@lib/logger";
import type { Category, CategoryGroup } from "@lib/types/actual-schema";
import {
	load as loadPortfolio,
	ownersInView,
} from "@features/workflows/portfolio/lib/store.svelte";
import {
	orderKey,
	readInsurance,
	recordKey,
	type ImportPlan,
	type Kind,
	type Ordered,
	type Records,
} from "./records";
import type { InsuranceData, Policy } from "./types";

const log = createLogger("insurance");

const EMPTY: InsuranceData = { policies: [], contacts: [], todos: [] };

export type Tab = "overview" | "setup";

const OPEN_KEY = "insurance-open";

export interface BudgetCategory {
	id: string;
	name: string;
	group: string;
	groupName: string;
	hidden: boolean;
}

export const insurance = $state({
	data: EMPTY as InsuranceData,
	/** Expense categories, in the budget's order. */
	categories: [] as BudgetCategory[],
	categoriesLoaded: false,
	/** Spent in each linked category this calendar year, in whole units. */
	spent: {} as Record<string, number>,
	status: "loading" as "loading" | "ready" | "failed",
	tab: "overview" as Tab,
	/** The policies whose cards are unfolded, kept in this browser. */
	open: lastShown<string[]>(OPEN_KEY, []),
});

export function setOpen(ids: string[], open: boolean): void {
	const rest = insurance.open.filter((id) => !ids.includes(id));
	insurance.open = open ? [...rest, ...ids] : rest;
	rememberShown(OPEN_KEY, insurance.open);
}

/** The policies someone in view manages, or all of them when everyone is. */
export function policiesInView(): Policy[] {
	const people = ownersInView();
	return people
		? insurance.data.policies.filter((policy) => policy.managerIds.some((id) => people.has(id)))
		: insurance.data.policies;
}

// Bumped by each write, so a read that started before it can't put the old records back.
let writes = 0;

async function loadCategories(): Promise<void> {
	const [groups, categories] = await Promise.all([
		query<(CategoryGroup & { hidden?: boolean })[]>("category_groups"),
		query<Category[]>("categories"),
	]);
	const bySort = (a: { sort_order?: number }, b: { sort_order?: number }) =>
		(a.sort_order ?? 0) - (b.sort_order ?? 0);
	insurance.categories = groups
		.filter((group) => !group.tombstone && !group.is_income)
		.sort(bySort)
		.flatMap((group) =>
			categories
				.filter((category) => category.group === group.id && !category.tombstone)
				.sort(bySort)
				.map(({ id, name, hidden }) => ({
					id,
					name,
					group: group.id,
					groupName: group.name,
					hidden: !!(hidden || group.hidden),
				})),
		);
	insurance.categoriesLoaded = true;
}

async function loadSpent(): Promise<void> {
	const linked = new Set(insurance.data.policies.flatMap((policy) => policy.categoryId ?? []));
	const today = isoDate();
	const entries = await Promise.all(
		[...linked].map(async (category) => {
			const sum = await calculate<number | null>(
				"transactions",
				{ $sum: "$amount" },
				{
					filter: {
						category,
						$and: [{ date: { $gte: `${today.slice(0, 4)}-01-01` } }, { date: { $lte: today } }],
					},
				},
			);
			return [category, -(sum ?? 0) / numberPrefs.scale] as const;
		}),
	);
	insurance.spent = Object.fromEntries(entries);
}

/** The records in the open budget, without showing them on the page. */
export const readRecords = async (): Promise<InsuranceData> =>
	readInsurance(await send<Record<string, string | null | undefined>>("preferences/get"));

async function loadRecords(): Promise<void> {
	await loadCurrency();
	let started: number;
	let prefs: Record<string, string | null | undefined>;
	do {
		started = writes;
		prefs = await send<Record<string, string | null | undefined>>("preferences/get");
	} while (started !== writes);
	insurance.data = readInsurance(prefs);
}

export async function load(): Promise<void> {
	try {
		// The people are the portfolio's owners.
		await Promise.all([loadRecords(), loadPortfolio()]);
		insurance.status = "ready";
	} catch (err) {
		log.error("failed to load", err);
		if (insurance.status === "loading") {
			insurance.status = "failed";
		}
		return;
	}
	try {
		await Promise.all([loadCategories(), loadSpent()]);
	} catch (err) {
		log.warn("failed to read the budget's categories", err);
	}
}

/** Starts from nothing, so a page opened on another budget never shows the last one's records. */
export function reset(): void {
	insurance.data = EMPTY;
	insurance.categories = [];
	insurance.categoriesLoaded = false;
	insurance.spent = {};
	insurance.status = "loading";
}

async function write(key: string, value: unknown): Promise<void> {
	writes++;
	// Actual can't delete a preference row, so a removed record is an empty one.
	await send("preferences/save", { id: key, value: value === null ? null : JSON.stringify(value) });
	writes++;
}

/** Saves a record to the budget. Only ever called from something the user did. */
export async function save<K extends Kind>(kind: K, item: Records[K]): Promise<void> {
	await write(recordKey(kind, item.id), item);
	await load();
}

export async function remove(kind: Kind, id: string): Promise<void> {
	await write(recordKey(kind, id), null);
	await load();
}

/** Puts the given records in this order; any that aren't in view keep their place. */
export async function setOrder(kind: Ordered, ids: string[]): Promise<void> {
	const arrange = <T extends { id: string }>(items: T[]): T[] => {
		const byId = new Map(items.map((item) => [item.id, item]));
		const moved = ids.flatMap((id) => byId.get(id) ?? []);
		const moving = new Set(moved.map((item) => item.id));
		return items.map((item) => (moving.has(item.id) ? moved.shift()! : item));
	};
	let all: { id: string }[];
	if (kind === "policy") {
		all = insurance.data.policies = arrange(insurance.data.policies);
	} else {
		all = insurance.data.todos = arrange(insurance.data.todos);
	}
	try {
		await write(
			orderKey(kind),
			all.map((item) => item.id),
		);
	} finally {
		await load();
	}
}

export async function saveImport(plan: ImportPlan): Promise<void> {
	try {
		for (const [kind, items] of [
			["policy", plan.policies],
			["contact", plan.contacts],
			["todo", plan.todos],
		] as const) {
			for (const item of items) {
				await write(recordKey(kind, item.id), item);
			}
		}
	} finally {
		await load();
	}
}
