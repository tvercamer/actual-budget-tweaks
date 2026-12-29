import {
	guessDateColumn,
	readAmount,
	readDate,
	type Table,
} from "@features/workflows/enhanced-schedules/lib/table";
import type { Plan } from "@features/workflows/enhanced-schedules/lib/types";
import { linesOf, splitAt, yearlyRate } from "./repay";
import type { Loan, LoanRecord, PartialSchedule, Payment } from "./types";

/** Finds a loan in a lender's repayment table, or in the columns of one imported in Schedules. */

// Dutch, French, German and English, as Belgian lenders write them.
const BALANCE = /openstaand|resterend|restant|saldo|solde|balance|outstanding|restschuld/i;
const INTEREST = /int(e)?rest|rente|int[ée]r[êe]t|zins/i;
const RATE = /voet|taux|rate|satz|%/i;
const CAPITAL = /kapitaal|capital|principal|hoofdsom|aflossing|amortis|tilgung/i;

export const isInterest = (name: string): boolean =>
	INTEREST.test(name) && !RATE.test(name) && !BALANCE.test(name) && !CAPITAL.test(name);
export const isCapital = (name: string): boolean =>
	CAPITAL.test(name) && !BALANCE.test(name) && !INTEREST.test(name);

const TOTAL =
	/betal|payment|to pay|mensualit|annu[iï]t|[eé]ch[eé]ance|totaa?l|maandlast|termijn|instal|zahlung/i;
export const isTotal = (name: string): boolean =>
	TOTAL.test(name) && !BALANCE.test(name) && !isInterest(name) && !isCapital(name);

/** Column names, empty for one that isn't found. */
export interface Columns {
	date: string;
	interest: string;
	capital: string;
	/** What's still owed; only used to check the rest. */
	balance: string;
}

export function guessColumns(table: Table): Columns {
	const named = (test: (name: string) => boolean) =>
		table.columns.find(({ name }) => test(name))?.name ?? "";
	return {
		// By name when a line of totals hides that the column holds dates.
		date: guessDateColumn(table)?.name ?? named((name) => /^(dat(e|um)|vervaldag)/i.test(name)),
		interest: named(isInterest),
		capital: named(isCapital),
		balance: named((name) => BALANCE.test(name)),
	};
}

export interface ReadLoan {
	opening: number;
	payments: Payment[];
	/** Rows with an amount but no date that can be read, such as a line of totals. */
	undated: number;
	/** Payments after which the table's own balance is another one than ours. */
	mismatches: number;
}

export function readLoanTable(
	table: Table,
	columns: Columns,
	options: { toMinor: (amount: number) => number; date1904: boolean; dayFirst: boolean },
): ReadLoan | null {
	const indexOf = (name: string) => table.columns.find((column) => column.name === name)?.index;
	const date = indexOf(columns.date);
	const interest = indexOf(columns.interest);
	const capital = indexOf(columns.capital);
	const balance = indexOf(columns.balance);
	if (date === undefined || interest === undefined || capital === undefined) {
		return null;
	}
	const rows: (Payment & { stated: number | null })[] = [];
	let undated = 0;
	for (const cells of table.rows) {
		const minor = (index: number) => Math.abs(options.toMinor(readAmount(cells[index]) ?? 0));
		const payment = { interest: minor(interest), capital: minor(capital) };
		if (!payment.interest && !payment.capital) {
			continue;
		}
		const day = readDate(cells[date], options);
		if (!day) {
			undated++;
			continue;
		}
		const known = balance !== undefined && readAmount(cells[balance]) !== null;
		rows.push({ ...payment, date: day, stated: known ? minor(balance) : null });
	}
	if (!rows.length) {
		return null;
	}
	rows.sort((a, b) => a.date.localeCompare(b.date));
	const repaid = rows.reduce((total, row) => total + row.capital, 0);

	// Some tables state what's owed after each payment, others what was owed before it.
	const misses = (opening: number, before: boolean): number => {
		let owed = opening;
		return rows.filter((row) => {
			const start = owed;
			owed -= row.capital;
			return row.stated !== null && Math.abs(row.stated - (before ? start : owed)) > 1;
		}).length;
	};
	const [first] = rows;
	const readings =
		first.stated === null
			? [{ opening: repaid, mismatches: 0 }]
			: [
					{ opening: first.stated + first.capital, before: false },
					{ opening: first.stated, before: true },
				].map(({ opening, before }) => ({ opening, mismatches: misses(opening, before) }));
	const { opening, mismatches } = readings.reduce((best, reading) =>
		reading.mismatches < best.mismatches ? reading : best,
	);
	return {
		// A table that can't be followed is taken to end at nothing owed.
		opening: opening >= repaid ? opening : repaid,
		payments: rows.map(({ stated: _, ...payment }) => payment),
		undated,
		mismatches,
	};
}

/** A loan as Schedules has it. */
export interface FoundLoan {
	/** The import's, so the loan keeps its own from the start. */
	id: string;
	file: string;
	sheet: string;
	payments: Payment[];
	partial: PartialSchedule | null;
	createdAt: number;
}

type Role = "interest" | "capital" | "total";
const ROLES: [Role, (name: string) => boolean][] = [
	["interest", isInterest],
	["capital", isCapital],
	["total", isTotal],
];

/** What a plan has per day: the payments it made before, and the ones it has from the file. */
function amountsOf({ entries, rows }: Plan): Map<string, number> {
	const start = rows[0]?.date;
	const amounts = new Map<string, number>();
	for (const { date, amount } of [
		...entries.filter((entry) => !start || entry.date < start),
		...rows,
	]) {
		amounts.set(date, (amounts.get(date) ?? 0) + Math.abs(amount));
	}
	return amounts;
}

const LOAN = /l(e|ee)ning|loan|hypoth|mortgage|krediet|cr[eé]dit|pr[eêé]t|aflos|kredit|darlehe/i;
/** Payments from which a schedule of only totals is taken for a loan without being called one. */
const MANY = 24;

/**
 * The loans among Schedules' imports. Any two of the interest, the capital and what's paid give the
 * third; with only what's paid, or only the capital, the yearly rate has to be filled in.
 */
export function loansInPlans(plans: Plan[]): FoundLoan[] {
	const groups = new Map<string, Plan[]>();
	for (const plan of plans) {
		const key = JSON.stringify([plan.file, plan.sheet]);
		groups.set(key, [...(groups.get(key) ?? []), plan]);
	}
	const roles = (group: Plan[]) =>
		ROLES.flatMap(([role, test]) => {
			const plan = group.findLast(({ amountColumn }) => test(amountColumn));
			return plan ? [{ role, plan }] : [];
		});
	// One column imported again from a file with another name still belongs with the others.
	const lone = new Map<string, Plan[]>();
	const sources: Plan[][] = [];
	for (const group of groups.values()) {
		if (roles(group).length > 1) {
			sources.push(group);
		} else {
			lone.set(group[0].sheet, [...(lone.get(group[0].sheet) ?? []), ...group]);
		}
	}
	return [...sources, ...lone.values()].flatMap((group): FoundLoan[] => {
		const known = roles(group);
		if (!known.length) {
			return [];
		}
		const [{ plan: first }] = known;
		const found = {
			id: first.id,
			file: first.file,
			sheet: first.sheet,
			createdAt: first.createdAt,
		};
		const amounts = new Map(known.map(({ role, plan }) => [role, amountsOf(plan)]));
		if (known.length === 1) {
			const [{ role, plan }] = known;
			const rows = [...amounts.get(role)!]
				.map(([date, amount]) => ({ date, amount }))
				.sort((a, b) => a.date.localeCompare(b.date));
			const named = [plan.name, plan.file, plan.sheet];
			return role !== "interest" && (rows.length >= MANY || named.some((name) => LOAN.test(name)))
				? [{ ...found, payments: [], partial: { role, rows } }]
				: [];
		}
		// Imports from different days start at different payments; before both do, one is missing.
		const dates = [
			...new Set([...amounts.values()].flatMap((byDate) => [...byDate.keys()])),
		].sort();
		const from = [...amounts.values()].map((byDate) => [...byDate.keys()].sort()[0] ?? "").sort();
		const payments = dates
			.filter((date) => date >= from[from.length - 1])
			.map((date): Payment => {
				const of = (role: Role) => amounts.get(role)?.get(date) ?? 0;
				return {
					date,
					interest: amounts.has("interest")
						? of("interest")
						: Math.max(0, of("total") - of("capital")),
					capital: amounts.has("capital")
						? of("capital")
						: Math.max(0, of("total") - of("interest")),
				};
			});
		return payments.length ? [{ ...found, payments, partial: null }] : [];
	});
}

const repaidIn = (payments: Payment[]): number =>
	payments.reduce((total, { capital }) => total + capital, 0);

/** What's saved about a loan nobody changed yet. */
export const blankRecord = ({ id, file, sheet, createdAt }: FoundLoan): LoanRecord => ({
	id,
	name: sheet,
	fee: "mortgage",
	borrowed: null,
	rate: null,
	extras: [],
	keep: "payment",
	hidden: false,
	opening: 0,
	payments: [],
	file,
	sheet,
	createdAt,
});

/** The rate a table has from the day a schedule starts, to a thousandth of a percent. */
function rateFrom({ opening, payments }: LoanRecord, start: string): number | null {
	const lines = linesOf(opening, payments).filter(({ date }) => date >= start);
	return lines.length
		? Math.round(yearlyRate(lines[0].balance + lines[0].capital, lines) * 1e5) / 1e5
		: null;
}

/** Whether a schedule still has the amounts of the table, so that has its interest too. */
function agrees({ payments }: LoanRecord, { role, rows }: PartialSchedule): boolean {
	const inTable = new Map<string, number>();
	for (const { date, interest, capital } of payments) {
		const amount = role === "capital" ? capital : interest + capital;
		inTable.set(date, (inTable.get(date) ?? 0) + amount);
	}
	const end = rows.at(-1)?.date ?? "";
	return (
		rows.every(({ date, amount }) => Math.abs((inTable.get(date) ?? 0) - amount) <= 1) &&
		!payments.some(({ date }) => date > end)
	);
}

/**
 * The loans to show. Schedules' imports lead, so a new table imported there is followed here too;
 * a table that's imported here as well adds the payments from before.
 */
export function combine(records: LoanRecord[], plans: Plan[]): Loan[] {
	const waiting = [...records];
	const scheduled = loansInPlans(plans).map((found): Loan => {
		const at = waiting.findIndex(({ id, sheet }) => id === found.id || sheet === found.sheet);
		const record = at < 0 ? blankRecord(found) : waiting.splice(at, 1)[0];
		const { partial } = found;
		if (partial && record.payments.length && agrees(record, partial)) {
			return { ...record, scheduled: true, partial: null };
		}
		// A schedule that no longer has the table's amounts is newer, at the same rate.
		const rate = partial ? (record.rate ?? rateFrom(record, partial.rows[0]?.date ?? "")) : null;
		const current = partial && rate !== null ? splitAt(rate, partial) : found.payments;
		const start = current[0]?.date ?? "";
		const payments = [...record.payments.filter(({ date }) => date < start), ...current];
		// Capital the table leaves open at its end stays open; the rest is what the payments repay.
		const open = record.opening - repaidIn(record.payments);
		return {
			...record,
			payments,
			opening: repaidIn(payments) + open,
			rate: rate ?? record.rate,
			scheduled: true,
			partial,
		};
	});
	return [
		...scheduled,
		...waiting
			.filter(({ payments }) => payments.length)
			.map((record) => ({ ...record, scheduled: false, partial: null })),
	].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
