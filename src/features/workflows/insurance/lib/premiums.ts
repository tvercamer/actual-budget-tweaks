import type { Frequency, Policy } from "./types";

const MONTHS: Record<Frequency, number> = { yearly: 12, halfyearly: 6, quarterly: 3, monthly: 1 };

export const perYear = ({ premium, frequency }: Pick<Policy, "premium" | "frequency">): number =>
	premium * (12 / MONTHS[frequency]);

export const total = (policies: Policy[]) => ({
	amount: policies.reduce((sum, policy) => sum + perYear(policy), 0),
	approximate: policies.some((policy) => policy.approximate),
});

/** The first payment on or after `today` (both YYYY-MM-DD), or null without a date to count from. */
export function nextPayment(
	{ paymentDate, frequency }: Pick<Policy, "paymentDate" | "frequency">,
	today: string,
): string | null {
	if (!paymentDate) {
		return null;
	}
	const [year, month, day] = paymentDate.split("-").map(Number);
	const [toYear, toMonth] = today.split("-").map(Number);
	const step = MONTHS[frequency];
	const at = (n: number): string => {
		const months = year * 12 + month - 1 + n * step;
		const y = Math.floor(months / 12);
		const m = (months % 12) + 1;
		// A payment on the 31st falls on the last day of a shorter month.
		const d = Math.min(day, new Date(y, m, 0).getDate());
		return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
	};
	const between = (toYear - year) * 12 + toMonth - month;
	const n = Math.max(0, Math.floor(between / step));
	return at(n) >= today ? at(n) : at(n + 1);
}
