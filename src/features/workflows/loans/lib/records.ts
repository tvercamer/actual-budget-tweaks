import type { Extra, Fee, LoanRecord, Payment } from "./types";

/** Each loan is its own row in Actual's synced preferences, like Portfolio's records. */
export const PREFIX = "abt-loan:";

export const loanKey = (id: string) => `${PREFIX}loan:${id}`;

type Raw = Record<string, unknown>;

const FEES: Fee[] = ["mortgage", "consumer", "none"];
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const isAmount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;

// Stored as [date, interest, capital]: a 25-year loan has 300 of them in one preference.
const readPayment = (value: unknown): Payment[] => {
	const [date, interest, capital] = list(value);
	return /^\d{4}-\d{2}-\d{2}$/.test(text(date)) && isAmount(interest) && isAmount(capital)
		? [{ date: text(date), interest, capital }]
		: [];
};

const readExtra = (value: unknown): Extra[] => {
	const { amount, month, every, times, fee } = (value ?? {}) as Raw;
	return isAmount(amount) && amount > 0 && /^\d{4}-(0[1-9]|1[0-2])$/.test(text(month))
		? [
				{
					amount,
					month: text(month),
					every: isAmount(every) ? every : 0,
					times: isAmount(times) && times > 0 ? times : null,
					fee: isAmount(fee) ? fee : null,
				},
			]
		: [];
};

// Synced data can come from another version of ABT, so every field is checked.
function readLoan(id: string, raw: Raw): LoanRecord | null {
	const payments = list(raw.payments).flatMap(readPayment);
	if (!text(raw.name) || !isAmount(raw.opening)) {
		return null;
	}
	return {
		id,
		name: text(raw.name),
		fee: FEES.find((fee) => fee === raw.fee) ?? "mortgage",
		borrowed: isAmount(raw.borrowed) && raw.borrowed > 0 ? raw.borrowed : null,
		rate: typeof raw.rate === "number" && raw.rate >= 0 && raw.rate < 1 ? raw.rate : null,
		extras: list(raw.extras).flatMap(readExtra),
		keep: raw.keep === "end" ? "end" : "payment",
		hidden: raw.hidden === true,
		opening: raw.opening,
		payments: payments.sort((a, b) => a.date.localeCompare(b.date)),
		file: text(raw.file),
		sheet: text(raw.sheet),
		createdAt: typeof raw.createdAt === "number" ? raw.createdAt : 0,
	};
}

export function readLoans(prefs: Record<string, string | null | undefined>): LoanRecord[] {
	const start = loanKey("");
	return Object.entries(prefs)
		.flatMap(([key, value]) => {
			if (!key.startsWith(start) || !value) {
				return [];
			}
			try {
				const raw: unknown = JSON.parse(value);
				const loan =
					raw && typeof raw === "object" ? readLoan(key.slice(start.length), raw as Raw) : null;
				return loan ? [loan] : [];
			} catch {
				return [];
			}
		})
		.sort((a, b) => a.createdAt - b.createdAt || a.name.localeCompare(b.name));
}

export const loanJson = ({ id: _, ...loan }: LoanRecord): string =>
	JSON.stringify({
		...loan,
		payments: loan.payments.map(({ date, interest, capital }) => [date, interest, capital]),
	});
