import { readPlans } from "@features/workflows/enhanced-schedules/lib/plans";
import { send } from "@lib/actual/actual-api";
import { loadCurrency } from "@lib/format/currency";
import { lastShown, rememberShown } from "@lib/last-shown";
import { createLogger } from "@lib/logger";
import { loanJson, loanKey, readLoans } from "./records";
import { combine } from "./tables";
import type { Loan, LoanRecord } from "./types";

const log = createLogger("loans");

const SHOWN_KEY = "loans-shown";

export const loans = $state({
	/** The ones with payments to show. */
	all: [] as Loan[],
	/** In Schedules, but without the rate that tells interest from capital. */
	unsplit: [] as Loan[],
	hidden: [] as Loan[],
	status: "loading" as "loading" | "ready" | "failed",
	/** The loan whose details are open, kept in this browser. */
	shown: lastShown<string>(SHOWN_KEY, ""),
});

let records: LoanRecord[] = [];

export function show(id: string): void {
	loans.shown = id;
	rememberShown(SHOWN_KEY, id);
}

// Bumped by each write, so a read that started before it can't put the old records back.
let writes = 0;

export async function load(): Promise<void> {
	try {
		await loadCurrency();
		let started: number;
		let prefs: Record<string, string | null | undefined>;
		do {
			started = writes;
			prefs = await send<Record<string, string | null | undefined>>("preferences/get");
		} while (started !== writes);
		records = readLoans(prefs);
		const all = combine(records, readPlans(prefs));
		const visible = all.filter((loan) => !loan.hidden);
		loans.all = visible.filter((loan) => loan.payments.length);
		loans.unsplit = visible.filter((loan) => !loan.payments.length);
		loans.hidden = all.filter((loan) => loan.hidden);
		loans.status = "ready";
	} catch (err) {
		log.error("failed to load", err);
		if (loans.status === "loading") {
			loans.status = "failed";
		}
	}
}

/** Starts from nothing, so a page opened on another budget never shows the last one's loans. */
export function reset(): void {
	records = [];
	loans.all = [];
	loans.unsplit = [];
	loans.hidden = [];
	loans.status = "loading";
}

async function write(id: string, record: LoanRecord | null): Promise<void> {
	writes++;
	// Actual can't delete a preference row, so a removed loan is an empty one.
	await send("preferences/save", { id: loanKey(id), value: record && loanJson(record) });
	writes++;
}

/** Saves loans to the budget. Only ever called from something the user did. */
export async function save(changed: LoanRecord[]): Promise<void> {
	try {
		for (const record of changed) {
			await write(record.id, record);
		}
	} finally {
		await load();
	}
}

/** Saves a change to one loan, without the payments that Schedules already keeps. */
export function change(loan: Loan, changes: Partial<LoanRecord>): Promise<void> {
	const { scheduled: _, partial: __, ...shown } = $state.snapshot(loan) as Loan;
	const saved = records.find(({ id }) => id === loan.id);
	return save([{ ...(saved ?? { ...shown, payments: [], opening: 0 }), ...changes }]);
}

export async function remove(id: string): Promise<void> {
	try {
		await write(id, null);
	} finally {
		await load();
	}
}
