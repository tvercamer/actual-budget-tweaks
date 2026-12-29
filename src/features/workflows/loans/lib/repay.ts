import type { Extra, Fee, Keep, Loan, PartialSchedule, Payment } from "./types";

/*
 * What a lender's repayment table says, and what an early repayment does to it. Everything follows
 * the table's own lines rather than one rate and one payment: a Belgian home loan's monthly rate is
 * (1 + yearly rate)^(1/12) - 1, its payments can rise or fall by design, and its rate can be
 * revised. In minor units (cents) and "YYYY-MM-DD" dates.
 */

/** A payment, with what's still owed after it. */
export interface Line extends Payment {
	balance: number;
}

const sum = (payments: Payment[], key: "interest" | "capital"): number =>
	payments.reduce((total, payment) => total + payment[key], 0);

export function linesOf(opening: number, payments: Payment[]): Line[] {
	let balance = opening;
	return payments.map((payment) => ({ ...payment, balance: (balance -= payment.capital) }));
}

/** Whole months from one day to another; the day of the month counts, month ends included. */
export function monthsBetween(from: string, to: string): number {
	const [fromYear, fromMonth, fromDay] = from.split("-").map(Number);
	const [toYear, toMonth, toDay] = to.split("-").map(Number);
	const months = (toYear - fromYear) * 12 + toMonth - fromMonth;
	const lastDay = new Date(Date.UTC(toYear, toMonth, 0)).getUTCDate();
	return toDay < fromDay && toDay < lastDay ? months - 1 : months;
}

/** The yearly rate the next year of payments is charged at, as Belgian lenders quote it. */
export function yearlyRate(opening: number, payments: Payment[]): number {
	const lines = linesOf(opening, payments).slice(0, 12);
	const owed = lines.reduce((total, line) => total + line.balance + line.capital, 0);
	if (!owed) {
		return 0;
	}
	const months =
		lines.length > 1
			? Math.max(1, monthsBetween(lines[0].date, lines[lines.length - 1].date) / (lines.length - 1))
			: 1;
	return (1 + sum(lines, "interest") / owed) ** (12 / months) - 1;
}

export interface Status {
	/** Payments made so far, today's included. */
	past: Line[];
	/** Payments still to come. */
	left: Line[];
	/** Capital still owed. */
	owed: number;
	capitalPaid: number;
	/** In the payments of the table that are past. */
	interestPaid: number;
	interestLeft: number;
	/** Capital that's left after the last payment in the table; more than 0 when it's incomplete. */
	remainder: number;
	rate: number;
}

export function statusOf(loan: Loan, today: string): Status {
	const lines = linesOf(loan.opening, loan.payments);
	const past = lines.filter((line) => line.date <= today);
	const left = lines.slice(past.length);
	const owed = past.at(-1)?.balance ?? loan.opening;
	return {
		past,
		left,
		owed,
		capitalPaid: Math.max(0, (loan.borrowed ?? loan.opening) - owed),
		interestPaid: sum(past, "interest"),
		interestLeft: sum(left, "interest"),
		remainder: lines.at(-1)?.balance ?? loan.opening,
		rate: yearlyRate(owed, left),
	};
}

/** Repaid on top of the payment at `index`. */
export interface Repayment {
	index: number;
	amount: number;
}

export interface NewPlan {
	/** What's repaid early, by date; less than asked for when less was owed. */
	early: { date: string; index: number; amount: number }[];
	/** Every payment still to come, the ones before the first early repayment included. */
	lines: Line[];
	interest: number;
	/** Interest saved against the lender's current table, before any fee. */
	saved: number;
	/** "YYYY-MM-DD" of the last payment. */
	end: string;
}

/** What's left to pay when each of `repayments`, in order, is paid on top of a payment in `left`. */
export function repayEarly(left: Line[], repayments: Repayment[], keep: Keep): NewPlan {
	const early: NewPlan["early"] = [];
	const lines: Line[] = [];
	let owed = left[0].balance + left[0].capital;
	let owedInTable = owed;
	// What was owed right after the last early repayment, and what the table had there.
	let base = { owed, table: owed };
	let next = 0;
	for (const [index, line] of left.entries()) {
		// Each period's own rate, so a revised one is followed and nothing repaid gives the same table.
		const interest = owedInTable > 0 ? Math.round((owed * line.interest) / owedInTable) : 0;
		// To the same end date, the capital comes down in the table's own rhythm, only smaller.
		const capital =
			keep === "end" || owed === owedInTable
				? owed - Math.round((line.balance * base.owed) / base.table)
				: Math.min(owed, line.interest + line.capital - interest);
		owed -= capital;
		owedInTable = line.balance;
		for (; repayments[next]?.index === index; next++) {
			const amount = Math.min(owed, repayments[next].amount);
			if (amount > 0) {
				owed -= amount;
				base = { owed, table: line.balance };
				early.push({ date: line.date, index, amount });
			}
		}
		lines.push({ date: line.date, interest, capital, balance: owed });
		if (owed <= 0) {
			break;
		}
	}
	const interest = sum(lines, "interest");
	return {
		early,
		lines,
		interest,
		saved: sum(left, "interest") - interest,
		end: lines[lines.length - 1].date,
	};
}

const monthNumber = (month: string): number => {
	const [year, of] = month.split("-").map(Number);
	return year * 12 + of - 1;
};

/** The payments in `left` an early repayment goes with; months that are past are left out. */
export function dueWith(left: Line[], { month, every, times }: Extra): number[] {
	const months = left.map((line) => monthNumber(line.date.slice(0, 7)));
	const count = every ? (times ?? Infinity) : 1;
	const due: number[] = [];
	for (let i = 0; i < count; i++) {
		const at = monthNumber(month) + i * every;
		// A loan that isn't paid monthly takes it with its next payment.
		const index = months.findIndex((other) => other >= at);
		if (index < 0 || left[index].balance <= 0) {
			break;
		}
		if (at >= months[0]) {
			due.push(index);
		}
	}
	return due;
}

export interface Planned extends NewPlan {
	early: (NewPlan["early"][number] & { fee: number })[];
	/** What the bank charges for all of them. */
	fees: number;
}

/** The new plan with every one of `extras` in it, and what each may cost. */
export function planWith(left: Line[], extras: Extra[], keep: Keep, kind: Fee): Planned {
	const repayments = extras
		.flatMap((extra) =>
			dueWith(left, extra).map((index) => ({ index, amount: extra.amount, extra })),
		)
		.sort((a, b) => a.index - b.index);
	const plan = repayEarly(left, repayments, keep);
	// Later ones find the loan paid off, so the ones that are left are the first.
	const early = plan.early.map((one, i) => ({
		...one,
		fee:
			repayments[i].extra.fee ??
			maximumFee(kind, {
				// Only a consumer loan's fee depends on what the ones before it left.
				left:
					kind === "consumer" && i ? repayEarly(left, repayments.slice(0, i), keep).lines : left,
				index: one.index,
				amount: one.amount,
			}),
	}));
	return { ...plan, early, fees: early.reduce((total, { fee }) => total + fee, 0) };
}

/** The plan with the early repayments that were saved; null without any still to come. */
export function savedPlan(loan: Loan, { left }: Status): Planned | null {
	const plan =
		left.length && loan.extras.length ? planWith(left, loan.extras, loan.keep, loan.fee) : null;
	return plan?.early.length ? plan : null;
}

/** A schedule's payments split into interest and capital, for a yearly rate. */
export function splitAt(rate: number, { role, rows }: PartialSchedule): Payment[] {
	const rates = rows.map(({ date }, i) => {
		// The first payment's period isn't in the table, so it's taken to be as long as the next.
		const [from, to] = i ? [rows[i - 1].date, date] : [date, rows[1]?.date ?? date];
		return (1 + rate) ** (Math.max(1, monthsBetween(from, to)) / 12) - 1;
	});
	// What's owed is worth exactly the payments that are still to come.
	let owed = Math.round(
		rows.reduceRight(
			(after, { amount }, i) =>
				role === "capital" ? after + amount : (after + amount) / (1 + rates[i]),
			0,
		),
	);
	return rows.map(({ date, amount }, i) => {
		const last = i === rows.length - 1;
		const interest = Math.round(owed * rates[i]);
		const capital = role === "capital" ? amount : last ? owed : amount - interest;
		owed -= capital;
		return {
			date,
			interest: role === "total" ? Math.max(0, amount - capital) : interest,
			capital,
		};
	});
}

/**
 * The most a lender may charge for it. For a home loan that's three months' interest on what's
 * repaid; for a consumer loan 1% of it, or 0.5% in the last year, and never more than the interest
 * that was still to come.
 */
export function maximumFee(
	fee: Fee,
	{ left, index, amount }: { left: Line[]; index: number; amount: number },
): number {
	const at = left[index];
	const after = left.slice(index + 1);
	if (fee === "none" || !after.length || !at.balance) {
		return 0;
	}
	if (fee === "mortgage") {
		const monthly = (1 + yearlyRate(at.balance, after)) ** (1 / 12) - 1;
		return Math.round(amount * monthly * 3);
	}
	const share = monthsBetween(at.date, after[after.length - 1].date) > 12 ? 0.01 : 0.005;
	const interest = (sum(after, "interest") * amount) / at.balance;
	return Math.round(Math.min(amount * share, interest));
}

/** Below a tenth of the loan, a home loan's contract may allow only one repayment a year. */
export const isSmall = (loan: Loan, amount: number): boolean =>
	loan.fee === "mortgage" && amount < (loan.borrowed ?? loan.opening) / 10;

/** The first year with more of those small repayments than the one a contract has to allow. */
export function crowdedYear(loan: Loan, early: NewPlan["early"]): string | null {
	const seen = new Set<string>();
	for (const { date, amount } of early) {
		const year = date.slice(0, 4);
		if (isSmall(loan, amount)) {
			if (seen.has(year)) {
				return year;
			}
			seen.add(year);
		}
	}
	return null;
}

export interface Year {
	year: string;
	interest: number;
	capital: number;
	balance: number;
	/** Payments in it. */
	count: number;
}

export function byYear(lines: Line[]): Year[] {
	const years = new Map<string, Year>();
	for (const { date, interest, capital, balance } of lines) {
		const year = date.slice(0, 4);
		const known = years.get(year);
		years.set(year, {
			year,
			interest: (known?.interest ?? 0) + interest,
			capital: (known?.capital ?? 0) + capital,
			balance,
			count: (known?.count ?? 0) + 1,
		});
	}
	return [...years.values()];
}
