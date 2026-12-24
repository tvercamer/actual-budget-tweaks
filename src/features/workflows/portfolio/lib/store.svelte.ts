import { calculate, query, refetchTransactions, send } from "@lib/actual/actual-api";
import { getCurrencyCode, loadCurrency } from "@lib/format/currency";
import { readInsurance } from "@features/workflows/insurance/lib/records";
import { isoDate } from "@lib/format/months";
import { numberPrefs } from "@lib/format/number-format.svelte";
import { createLogger } from "@lib/logger";
import { UNASSIGNED, balanceGaps, replay, type BalanceGap } from "./calculations";
import { exchangeRate, latestPrice } from "./market";
import type { ImportPlan } from "./csv";
import {
	CURRENCY_KEY,
	orderKey,
	readPortfolio,
	recordKey,
	type Kind,
	type Ordered,
	type Records,
} from "./records";
import type { Asset, PortfolioData } from "./types";

const log = createLogger("portfolio");

const EMPTY: PortfolioData = {
	currency: null,
	owners: [],
	profiles: [],
	accounts: [],
	assets: [],
	transactions: [],
};

export interface ActualAccount {
	id: string;
	name: string;
	closed: boolean;
	/** In the budget's minor units. */
	balance: number;
	/** What was added since its cash is tracked, without Update Accounts' own; also in minor units. */
	cashFlow: number;
}

/** The note on what Update Accounts adds, which also tells it apart from money coming in or out. */
const UPDATE_NOTE = "Portfolio update";

export type Tab = "overview" | "assets" | "accounts" | "transactions";

export const portfolio = $state({
	data: EMPTY as PortfolioData,
	actualAccounts: [] as ActualAccount[],
	/** Who manages an insurance, so stays in the list of owners. */
	managerIds: new Set<string>(),
	status: "loading" as "loading" | "ready" | "failed",
	/** "all", "owner:<id>" or "profile:<id>". */
	view: "all",
	/** The page's open tab and asset, kept for when it reopens. */
	tab: "overview" as Tab,
	assetId: null as string | null,
});

const ledger = $derived(replay(portfolio.data.transactions));
export const positions = () => ledger.positions;
export const sales = () => ledger.sales;
export const oversold = () => ledger.oversold;

/** The currency every total is in: fixed by the first record, the budget's own until then. */
export function baseCurrency(): string {
	return portfolio.data.currency ?? (getCurrencyCode() || "EUR");
}

/** Whether values and Actual's balances are in one currency, so subtracting them means something. */
export const comparable = () => !getCurrencyCode() || getCurrencyCode() === baseCurrency();

/** The owners in view, or null for everyone. */
export function ownersInView(): Set<string> | null {
	const [kind, id] = portfolio.view.split(":");
	const { owners, profiles } = portfolio.data;
	if (kind === "owner" && owners.some((owner) => owner.id === id)) {
		return new Set([id]);
	}
	const profile = kind === "profile" && profiles.find((p) => p.id === id);
	return profile ? new Set(profile.ownerIds) : null;
}

export function ownerName(id: string): string {
	if (id === UNASSIGNED) {
		return "Unassigned";
	}
	return portfolio.data.owners.find((owner) => owner.id === id)?.name ?? "Unknown owner";
}

/** An id that also works over plain http, where crypto.randomUUID doesn't exist. */
export function newId(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Bumped by each write, so a read that started before it can't put the old records back.
let writes = 0;

async function loadActualAccounts(): Promise<ActualAccount[]> {
	const rows = await query("accounts", { select: ["id", "name", "closed"] });
	// Only linked accounts show a balance, so only those are added up.
	const linked = new Map(portfolio.data.accounts.map((a) => [a.actualAccountId, a]));
	return Promise.all(
		rows.map(async ({ id, name, closed }) => {
			const cash = linked.get(id)?.cash;
			const since = cash && { account: id, date: { $gt: cash.date } };
			const [balance, added, updates] = await Promise.all([
				linked.has(id) ? sumOf({ account: id }) : 0,
				since ? sumOf(since) : 0,
				since ? sumOf({ ...since, notes: UPDATE_NOTE }) : 0,
			]);
			return { id, name, closed, balance, cashFlow: added - updates };
		}),
	);
}

const sumOf = async (filter: Record<string, unknown>): Promise<number> =>
	(await calculate("transactions", { $sum: "$amount" }, { filter, options: { splits: "none" } })) ??
	0;

/** Linked accounts go by their name in Actual; the saved one is for when that account is gone. */
function withActualNames(data: PortfolioData): PortfolioData {
	const names = new Map(portfolio.actualAccounts.map(({ id, name }) => [id, name]));
	const accounts = data.accounts.map((account) => ({
		...account,
		name: names.get(account.actualAccountId ?? "") ?? account.name,
	}));
	return { ...data, accounts: accounts.sort((a, b) => a.name.localeCompare(b.name)) };
}

async function refreshActualAccounts(): Promise<void> {
	try {
		portfolio.actualAccounts = await loadActualAccounts();
		portfolio.data = withActualNames(portfolio.data);
	} catch (err) {
		log.warn("failed to read Actual's accounts", err);
	}
}

export async function load(): Promise<void> {
	try {
		await loadCurrency();
		let started: number;
		let prefs: Record<string, string | null | undefined>;
		do {
			started = writes;
			prefs = await send<Record<string, string | null | undefined>>("preferences/get");
		} while (started !== writes);
		portfolio.data = withActualNames(readPortfolio(prefs));
		portfolio.managerIds = new Set(readInsurance(prefs).policies.flatMap((p) => p.managerIds));
		portfolio.status = "ready";
	} catch (err) {
		log.error("failed to load", err);
		if (portfolio.status === "loading") {
			portfolio.status = "failed";
		}
		return;
	}
	await refreshActualAccounts();
}

/** Starts from nothing, so a page opened on another budget never shows the last one's records. */
export function reset(): void {
	portfolio.data = EMPTY;
	portfolio.actualAccounts = [];
	portfolio.managerIds = new Set();
	portfolio.status = "loading";
}

async function write(id: string, value: unknown): Promise<void> {
	writes++;
	// Actual can't delete a preference row, so a removed record is an empty one.
	await send("preferences/save", { id, value: value === null ? null : JSON.stringify(value) });
	writes++;
}

/** Saves a record to the budget. Only ever called from something the user did. */
export async function save<K extends Kind>(kind: K, item: Records[K]): Promise<void> {
	if (!portfolio.data.currency && (kind === "asset" || kind === "tx")) {
		await write(CURRENCY_KEY, baseCurrency());
	}
	await write(recordKey(kind, item.id), item);
	await load();
}

export async function remove(kind: Kind, id: string): Promise<void> {
	await write(recordKey(kind, id), null);
	await load();
}

export async function setCurrency(code: string): Promise<void> {
	await write(CURRENCY_KEY, code);
	await load();
}

/** Puts owners or profiles in the order of `ids`, on screen right away. */
export async function setOrder(kind: Ordered, ids: string[]): Promise<void> {
	const arrange = <T extends { id: string }>(items: T[]) =>
		[...items].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
	if (kind === "owner") {
		portfolio.data.owners = arrange(portfolio.data.owners);
	} else {
		portfolio.data.profiles = arrange(portfolio.data.profiles);
	}
	try {
		await write(orderKey(kind), ids);
	} finally {
		await load();
	}
}

/** Saves what an import adds and changes, what others refer to first. */
export async function saveImport(plan: ImportPlan): Promise<void> {
	try {
		if (!portfolio.data.currency) {
			await write(CURRENCY_KEY, plan.currency);
		}
		for (const [kind, items] of [
			["owner", plan.owners],
			["account", plan.accounts],
			["asset", plan.assets],
			["tx", plan.transactions],
		] as const) {
			for (const item of items) {
				await write(recordKey(kind, item.id), item);
			}
		}
	} finally {
		await load();
	}
}

/** Deletes an asset with its transactions, those first so a failure can't leave them orphaned. */
export async function removeAsset(id: string): Promise<void> {
	try {
		for (const tx of portfolio.data.transactions.filter((t) => t.assetId === id)) {
			await write(recordKey("tx", tx.id), null);
		}
		await write(recordKey("asset", id), null);
	} finally {
		await load();
	}
}

export interface PriceUpdate {
	updated: number;
	failed: string[];
	/** Assets without a symbol, which only change by hand. */
	manual: number;
}

/** Fetches the latest price and exchange rate of every active asset and saves them. */
export async function updatePrices(): Promise<PriceUpdate> {
	const base = baseCurrency();
	const active = portfolio.data.assets.filter((asset) => !asset.archived);
	const priced = active.filter((asset) => asset.symbol);
	const rates = new Map<string, Promise<{ date: string; price: number }>>();
	const rateFor = (currency: string) => {
		const found = rates.get(currency) ?? exchangeRate(currency, base);
		rates.set(currency, found);
		return found;
	};
	const failed: string[] = [];
	const refreshed = await Promise.all(
		priced.map(async (asset): Promise<Asset | null> => {
			try {
				const { currency, price, date } = await latestPrice(asset.symbol);
				// A different currency means the symbol no longer means this asset.
				if (currency !== asset.currency) {
					throw new Error(`${asset.symbol} is quoted in ${currency}, not ${asset.currency}`);
				}
				const next = { ...$state.snapshot(asset), price, priceDate: date };
				if (currency === base) {
					return next;
				}
				const rate = await rateFor(currency);
				return { ...next, rate: rate.price, rateDate: rate.date };
			} catch (err) {
				log.warn("price update failed", err);
				failed.push(asset.name);
				return null;
			}
		}),
	);
	try {
		for (const asset of refreshed) {
			if (asset) {
				await write(recordKey("asset", asset.id), asset);
			}
		}
	} finally {
		await load();
	}
	return {
		updated: refreshed.filter(Boolean).length,
		failed,
		manual: active.length - priced.length,
	};
}

/** What Update Accounts would add, from balances read now rather than when the page opened. */
export async function readGaps(): Promise<BalanceGap[]> {
	portfolio.actualAccounts = await loadActualAccounts();
	return comparable()
		? balanceGaps(portfolio.data, portfolio.actualAccounts, numberPrefs.scale)
		: [];
}

/** Finds the payees with these names, adding to Actual the ones it doesn't have. */
async function payeeIds(names: string[]): Promise<Map<string, string>> {
	const payees = await query("payees", { select: ["id", "name", "transfer_acct"] });
	// Not the ones Actual keeps for transfers: those would add a transaction to another account too.
	const known = new Map(
		payees.filter((p) => p.name && !p.transfer_acct).map((p) => [p.name.toLowerCase(), p.id]),
	);
	for (const name of names) {
		if (!known.has(name.toLowerCase())) {
			known.set(name.toLowerCase(), await send<string>("payee-create", { name }));
		}
	}
	return known;
}

/** Saves the bank or broker of accounts that had none, by the account's id. */
export async function saveProviders(providers: Record<string, string>): Promise<void> {
	try {
		for (const account of portfolio.data.accounts) {
			const provider = providers[account.id]?.trim();
			if (provider) {
				await write(recordKey("account", account.id), { ...$state.snapshot(account), provider });
			}
		}
	} finally {
		await load();
	}
}

/** Adds a transaction to each account in Actual that's off, and returns their ids. */
export async function updateAccounts(): Promise<string[]> {
	const gaps = await readGaps();
	const names = gaps.map(({ account }) => account.provider.trim());
	if (names.includes("")) {
		throw new Error("An account has no bank or broker to use as the payee");
	}
	const payees = await payeeIds(names);
	const added = await Promise.all(
		gaps.map(async ({ account, actualAccountId, amount }) => {
			const transaction = {
				id: newId(),
				account: actualAccountId,
				date: isoDate(),
				amount,
				payee: payees.get(account.provider.trim().toLowerCase()),
				notes: UPDATE_NOTE,
				cleared: true,
			};
			// Rules may only choose the stream: any other change would leave the balance off again.
			const { category } = await send<{ category?: string | null }>("rules-run", { transaction });
			return { ...transaction, category: category ?? null };
		}),
	);
	if (added.length) {
		// In one go, so it's also undone in one go.
		await writeTransactions({ added });
	}
	return added.map(({ id }) => id);
}

/** Takes back what Update Accounts added, whatever was changed since. */
export const removeUpdates = (ids: string[]): Promise<void> =>
	writeTransactions({ deleted: ids.map((id) => ({ id })) });

async function writeTransactions(changes: Record<string, unknown[]>): Promise<void> {
	await send("transactions-batch-update", changes);
	await refetchTransactions().catch(() => false);
	await refreshActualAccounts();
}
