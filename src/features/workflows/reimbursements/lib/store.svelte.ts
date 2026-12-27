import { newId } from "@features/workflows/portfolio/lib/store.svelte";
import { invalidateQueries, query, refetchTransactions, send } from "@lib/actual/actual-api";
import { loadCurrency } from "@lib/format/currency";
import { isoDaysAgo } from "@lib/format/months";
import { createLogger } from "@lib/logger";
import type { Category, Payee as ActualPayee } from "@lib/types/actual-schema";
import {
	aliasKey,
	claimKey,
	paymentKey,
	readReimbursements,
	type Claim,
	type ReimbursementData,
} from "./records";
import { settle, type ClaimState, type Payee, type Payment, type Settlement } from "./settle";

const log = createLogger("reimbursements");

/** How far back expenses are offered to choose from. */
const EXPENSE_DAYS = 180;

/** Money that went out. */
export interface Expense {
	id: string;
	date: string;
	/** In minor units, above zero. */
	amount: number;
	name: string;
	account: string;
}

interface Row {
	id: string;
	date: string;
	amount: number;
	payee: string | null;
	payeeName: string | null;
	importedPayee: string | null;
	category: string | null;
	starting_balance_flag: boolean;
	accountName: string;
	offbudget: boolean;
}

const COLUMNS: (string | Record<string, string>)[] = [
	"id",
	"date",
	"amount",
	"payee",
	{ payeeName: "payee.name" },
	{ importedPayee: "imported_payee" },
	"category",
	"starting_balance_flag",
	{ accountName: "account.name" },
	{ offbudget: "account.offbudget" },
];

interface Loaded extends Settlement {
	data: ReimbursementData;
	payments: Payment[];
	payees: Payee[];
	/** The category names of the budget. */
	categories: Record<string, string>;
	/** The category of each claim's expense. */
	expenseCategories: Record<string, string>;
	/** Payments on the budget that aren't in a category yet. */
	uncategorized: Set<string>;
}

const EMPTY: Loaded = {
	data: { claims: [], payments: {}, aliases: {} },
	claims: [],
	questions: [],
	unused: new Map(),
	payments: [],
	payees: [],
	categories: {},
	expenseCategories: {},
	uncategorized: new Set(),
};

// Replaced as a whole on each load, so nothing in it has to be watched by itself.
let loaded = $state.raw<Loaded>(EMPTY);
let status = $state<"loading" | "ready" | "failed">("loading");

export const reimbursements = {
	get current() {
		return loaded;
	},
	get status() {
		return status;
	},
};

const nameOf = (row: Row): string => row.payeeName || row.importedPayee || "Unknown payee";

const toExpense = (row: Row): Expense => ({
	id: row.id,
	date: row.date,
	amount: -row.amount,
	name: nameOf(row),
	account: row.accountName,
});

async function readPayments(data: ReimbursementData): Promise<Row[]> {
	if (!data.claims.length) {
		return [];
	}
	// The claims are in order of date.
	const since = { date: { $gte: data.claims[0].date } };
	// One chosen by hand can be from before the expense, such as an advance.
	const chosen = Object.keys(data.payments);
	const rows = await query<Row[]>("transactions", {
		filter: {
			amount: { $gt: 0 },
			transfer_id: null,
			$or: chosen.length ? [since, { id: { $oneof: chosen } }] : [since],
		},
		select: COLUMNS,
		// A split's own lines, so a repayment paid out with a salary can be split off and recognized.
		options: { splits: "inline" },
	});
	return rows.filter((row) => !row.starting_balance_flag);
}

/** The reimbursements in the open budget and what paid them back, without showing them. */
export async function readAll(): Promise<Loaded> {
	const [prefs, payees, categories] = await Promise.all([
		send<Record<string, string | null | undefined>>("preferences/get"),
		query<ActualPayee[]>("payees"),
		query<Category[]>("categories"),
		loadCurrency(),
	]);
	const data = readReimbursements(prefs);
	const expenses = data.claims.flatMap(({ transactionId }) => transactionId ?? []);
	const [rows, expenseRows] = await Promise.all([
		readPayments(data),
		expenses.length
			? query<Pick<Row, "id" | "category">[]>("transactions", {
					filter: { id: { $oneof: [...new Set(expenses)] } },
					select: ["id", "category"],
					options: { splits: "all" },
				})
			: [],
	]);
	const income = new Set(categories.filter((c) => c.is_income).map((c) => c.id));
	const payments = rows.map((row): Payment => ({
		id: row.id,
		date: row.date,
		amount: row.amount,
		payeeId: row.payee,
		payeeName: nameOf(row),
		income: !!row.category && income.has(row.category),
	}));
	const people = payees
		.filter((payee) => !payee.transfer_acct && payee.name)
		.map(({ id, name }) => ({ id, name }))
		.sort((a, b) => a.name.localeCompare(b.name));
	return {
		...settle(data, payments, people),
		data,
		payments,
		payees: people,
		categories: Object.fromEntries(categories.map(({ id, name }) => [id, name])),
		expenseCategories: Object.fromEntries(
			expenseRows.flatMap(({ id, category }) => (category ? [[id, category]] : [])),
		),
		uncategorized: new Set(
			rows.filter((row) => !row.category && !row.offbudget).map((row) => row.id),
		),
	};
}

// Bumped by each write and load, so a slower read from before it can't put old records back.
let version = 0;

export async function load(): Promise<void> {
	const started = ++version;
	try {
		const next = await readAll();
		if (started === version) {
			loaded = next;
			status = "ready";
		}
	} catch (err) {
		log.error("failed to load", err);
		if (started === version && status === "loading") {
			status = "failed";
		}
	}
}

/** Starts from nothing, so a page opened on another budget never shows the last one's records. */
export function reset(): void {
	version++;
	loaded = EMPTY;
	status = "loading";
}

async function write(key: string, value: unknown): Promise<void> {
	version++;
	// Actual can't delete a preference row, so a removed record is an empty one.
	await send("preferences/save", { id: key, value: value === null ? null : JSON.stringify(value) });
}

/** Runs some writes, then shows the result, also when one of them failed. */
async function change(writes: () => Promise<void>): Promise<void> {
	try {
		await writes();
	} finally {
		await load();
	}
}

/** The payee with this name, made in Actual when there isn't one. */
async function payeeFor(name: string): Promise<Payee> {
	const wanted = name.trim();
	const same = loaded.payees.find((p) => p.name.toLowerCase() === wanted.toLowerCase());
	if (same) {
		return same;
	}
	const id = await send<string>("payee-create", { name: wanted });
	invalidateQueries(["payees"]);
	const payee = { id, name: wanted };
	loaded = { ...loaded, payees: [...loaded.payees, payee] };
	return payee;
}

export type ClaimDetails = Pick<Claim, "description" | "date" | "transactionId">;

export const addClaims = (
	details: ClaimDetails,
	shares: { name: string; amount: number }[],
): Promise<void> =>
	change(async () => {
		const now = Date.now();
		for (const [i, share] of shares.entries()) {
			const payee = await payeeFor(share.name);
			const claim: Claim = {
				...details,
				id: newId(),
				payeeId: payee.id,
				name: payee.name,
				amount: share.amount,
				settled: "",
				createdAt: now + i,
			};
			await write(claimKey(claim.id), claim);
		}
	});

export const updateClaim = (claim: Claim, name: string): Promise<void> =>
	change(async () => {
		const state = loaded.claims.find((s) => s.claim.id === claim.id);
		// Unless it was changed, so a claim keeps following the payee it was made for.
		const payee =
			state && state.personName === name.trim()
				? { id: claim.payeeId, name: claim.name }
				: await payeeFor(name);
		await write(claimKey(claim.id), { ...claim, payeeId: payee.id, name: payee.name });
	});

export const removeClaim = (id: string): Promise<void> => change(() => write(claimKey(id), null));

/** Marks what's left as settled, for money that never came into the budget; empty opens it again. */
export const setSettled = (claim: Claim, date: string): Promise<void> =>
	change(() => write(claimKey(claim.id), { ...claim, settled: date }));

/** The claims a payment pays back now. */
const paidBy = (paymentId: string): string[] =>
	loaded.claims
		.filter((state) => state.parts.some((part) => part.payment.id === paymentId))
		.map((state) => state.claim.id);

/** Counts a payment towards these claims too, and with `always` everything else its payee pays. */
export const countPayment = (
	payment: Payment,
	claims: ClaimState[],
	always = false,
): Promise<void> =>
	change(async () => {
		const claimIds = [...new Set([...paidBy(payment.id), ...claims.map((s) => s.claim.id)])];
		await write(paymentKey(payment.id), { claimIds });
		if (always && payment.payeeId) {
			await write(aliasKey(payment.payeeId), { payeeId: claims[0].person });
		}
	});

/** Never counts this payment as a repayment, until it's chosen by hand. */
export const ignorePayment = (paymentId: string): Promise<void> =>
	change(() => write(paymentKey(paymentId), { claimIds: [] }));

/** Says which payee someone is now, after theirs was merged or deleted. */
export const setPayeeOf = (person: string, payeeId: string): Promise<void> =>
	change(() => write(aliasKey(payeeId), { payeeId: person }));

/** Payments that could pay back more, the newest first. */
export function availablePayments(): (Payment & { left: number })[] {
	return loaded.payments
		.map((payment) => ({ ...payment, left: loaded.unused.get(payment.id) ?? 0 }))
		.filter(({ left }) => left > 0)
		.sort((a, b) => b.date.localeCompare(a.date));
}

/** The category to suggest for a repayment without one: that of what it paid back. */
export function categoryFor(paymentId: string): { id: string; name: string } | null {
	if (!loaded.uncategorized.has(paymentId)) {
		return null;
	}
	const found = new Set(
		loaded.claims
			.filter((state) => state.parts.some((part) => part.payment.id === paymentId))
			.map(({ claim }) => loaded.expenseCategories[claim.transactionId ?? ""]),
	);
	const [id] = found;
	return found.size === 1 && id && loaded.categories[id]
		? { id, name: loaded.categories[id] }
		: null;
}

export const setCategory = (paymentId: string, category: string): Promise<void> =>
	change(async () => {
		await send("transactions-batch-update", { updated: [{ id: paymentId, category }] });
		await refetchTransactions().catch(() => false);
	});

/** One expense, or null when it's gone or no expense. */
export async function readExpense(id: string): Promise<Expense | null> {
	const [row] = await query<Row[]>("transactions", {
		filter: { id, amount: { $lt: 0 }, transfer_id: null },
		select: COLUMNS,
		options: { splits: "all" },
	});
	return row ? toExpense(row) : null;
}

/** Recent expenses, the newest first. */
export async function readExpenses(): Promise<Expense[]> {
	const rows = await query<Row[]>("transactions", {
		filter: { amount: { $lt: 0 }, transfer_id: null, date: { $gte: isoDaysAgo(EXPENSE_DAYS) } },
		select: COLUMNS,
		options: { splits: "none" },
	});
	return rows.filter((row) => !row.starting_balance_flag).map(toExpense);
}
