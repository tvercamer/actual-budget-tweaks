import { span } from "@features/workflows/loan-payoff/format";
import { fmtNumber } from "@lib/format/currency";
import { monthsBetween } from "./repay";
import type { Fee } from "./types";

export const FEES: { value: Fee; label: string }[] = [
	{ value: "mortgage", label: "Home loan: up to 3 months' interest" },
	{ value: "consumer", label: "Consumer loan: up to 1%, or 0.5% in the last year" },
	{ value: "none", label: "No fee" },
];

export const fmtRate = (rate: number): string => `${fmtNumber(rate * 100, { min: 2, max: 2 })}%`;

/** "14y 3m" from one day to another. */
export const timeTo = (from: string, to: string): string =>
	span(Math.max(0, monthsBetween(from, to)));
