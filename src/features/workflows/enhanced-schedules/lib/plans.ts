import type { Direction, Entry, Plan, Row } from "./types";

/** Each plan is its own row in Actual's synced preferences, like Portfolio's records. */
export const PREFIX = "abt-schedules:";

export const planKey = (id: string) => `${PREFIX}plan:${id}`;

type Raw = Record<string, unknown>;

const DIRECTIONS: Direction[] = ["out", "in", "file"];
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const isDate = (value: unknown): value is string => /^\d{4}-\d{2}-\d{2}$/.test(text(value));
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

// Rows are stored as [date, amount] pairs: a 25-year loan has 300 of them in one preference.
const readRow = (value: unknown): Row[] => {
	const [date, amount] = list(value);
	return isDate(date) && Number.isInteger(amount) ? [{ date, amount: amount as number }] : [];
};

const readEntry = (value: unknown): Entry[] => {
	const scheduleId = text(list(value)[2]);
	return scheduleId ? readRow(value).map((row) => ({ ...row, scheduleId })) : [];
};

// Synced data can come from another version of ABT, so every field is checked.
function readPlan(id: string, raw: Raw): Plan | null {
	const name = text(raw.name);
	const accountId = text(raw.accountId);
	if (!name || !accountId) {
		return null;
	}
	return {
		id,
		name,
		file: text(raw.file),
		sheet: text(raw.sheet),
		dateColumn: text(raw.dateColumn),
		amountColumn: text(raw.amountColumn),
		direction: DIRECTIONS.find((direction) => direction === raw.direction) ?? "out",
		accountId,
		payeeId: text(raw.payeeId) || null,
		categoryId: text(raw.categoryId) || null,
		approximate: raw.approximate === true,
		post: raw.post === true,
		until: isDate(raw.until) ? raw.until : "",
		rows: list(raw.rows).flatMap(readRow),
		entries: list(raw.entries).flatMap(readEntry),
		createdAt: typeof raw.createdAt === "number" ? raw.createdAt : 0,
	};
}

export function readPlans(prefs: Record<string, string | null | undefined>): Plan[] {
	const start = planKey("");
	return Object.entries(prefs)
		.flatMap(([key, value]) => {
			if (!key.startsWith(start) || !value) {
				return [];
			}
			try {
				const raw: unknown = JSON.parse(value);
				const plan =
					raw && typeof raw === "object" ? readPlan(key.slice(start.length), raw as Raw) : null;
				return plan ? [plan] : [];
			} catch {
				return [];
			}
		})
		.sort((a, b) => a.createdAt - b.createdAt);
}

export const planJson = (plan: Plan): string =>
	JSON.stringify({
		...plan,
		rows: plan.rows.map(({ date, amount }) => [date, amount]),
		entries: plan.entries.map(({ date, amount, scheduleId }) => [date, amount, scheduleId]),
	});

/** The same day `months` later, or that month's last day when it's shorter. */
export function addMonths(date: string, months: number): string {
	const [year, month, day] = date.split("-").map(Number);
	const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
	return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last)))
		.toISOString()
		.slice(0, 10);
}

export const rowsUntil = (rows: Row[], until: string): Row[] =>
	until ? rows.filter((row) => row.date <= until) : rows;

export interface Changes {
	create: Entry[];
	/** Entries whose amount changed, or all that are left when a setting did. */
	update: Entry[];
	remove: Entry[];
	/** What the plan has afterwards, past payments included. */
	entries: Entry[];
}

const SETTINGS = ["name", "accountId", "payeeId", "categoryId", "approximate", "post"] as const;

/**
 * What has to change in Actual to go from the saved plan to `next`. Only days from today on are
 * touched, and `live` (the schedules that still exist) tells which ones have to be made again.
 */
export function changesFor(
	next: Plan,
	saved: Plan | null,
	{ today, live, newId }: { today: string; live: Set<string>; newId: () => string },
): Changes {
	const changes: Changes = { create: [], update: [], remove: [], entries: [] };
	const upcoming = new Map<string, Entry[]>();
	for (const entry of saved?.entries ?? []) {
		if (entry.date < today) {
			changes.entries.push(entry);
		} else if (live.has(entry.scheduleId)) {
			upcoming.set(entry.date, [...(upcoming.get(entry.date) ?? []), entry]);
		}
	}
	const resettled = !!saved && SETTINGS.some((key) => saved[key] !== next[key]);
	for (const row of rowsUntil(next.rows, next.until)) {
		if (row.date < today) {
			continue;
		}
		const known = upcoming.get(row.date)?.shift();
		const entry = { ...row, scheduleId: known?.scheduleId ?? newId() };
		changes.entries.push(entry);
		if (!known) {
			changes.create.push(entry);
		} else if (resettled || known.amount !== row.amount) {
			changes.update.push(entry);
		}
	}
	changes.remove = [...upcoming.values()].flat();
	return changes;
}

/** A name for each entry's schedule; Actual wants them unique, also for two on one day. */
export function scheduleNames(plan: Plan, entries: Entry[]): Map<string, string> {
	const seen = new Map<string, number>();
	return new Map(
		entries.map(({ date, scheduleId }) => {
			const count = (seen.get(date) ?? 0) + 1;
			seen.set(date, count);
			return [scheduleId, `${plan.name} ${date}${count > 1 ? ` (${count})` : ""}`];
		}),
	);
}

interface ExistingSchedule {
	id: string;
	name?: string | null;
	completed?: boolean;
	tombstone?: boolean;
	_account?: string | null;
	_amount?: unknown;
	_amountOp?: string | null;
	_date?: unknown;
}

const DAY = 86_400_000;

/** Schedules that would claim the same transactions as `rows`, so both would expect one payment. */
export function overlapping<S extends ExistingSchedule>(
	schedules: S[],
	{ accountId, rows, own }: { accountId: string; rows: Row[]; own: Set<string> },
): S[] {
	return schedules.filter((schedule) => {
		if (
			schedule.completed ||
			schedule.tombstone ||
			schedule._account !== accountId ||
			own.has(schedule.id)
		) {
			return false;
		}
		const amount = schedule._amount as number | { num1: number; num2: number } | null | undefined;
		if (amount == null) {
			return false;
		}
		const [a, b] = typeof amount === "number" ? [amount, amount] : [amount.num1, amount.num2];
		// Actual's "approximately" is within 7.5%.
		const slack = schedule._amountOp === "isapprox" ? Math.abs(a) * 0.075 : 0;
		const day = typeof schedule._date === "string" ? Date.parse(schedule._date) : null;
		return rows.some(
			(row) =>
				row.amount >= Math.min(a, b) - slack &&
				row.amount <= Math.max(a, b) + slack &&
				(day === null || Math.abs(Date.parse(row.date) - day) <= 2 * DAY),
		);
	});
}
