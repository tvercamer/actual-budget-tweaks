/** What the lender may charge for repaying early, by the kind of loan Belgian law has rules for. */
export type Fee = "mortgage" | "consumer" | "none";

/** One line of the lender's repayment table, in minor units. */
export interface Payment {
	date: string;
	interest: number;
	capital: number;
}

/** What stays the same after an early repayment: the payments, or the end date. */
export type Keep = "payment" | "end";

/** An early repayment that's planned, once or again and again. */
export interface Extra {
	amount: number;
	/** "YYYY-MM" of the first one, paid together with that month's payment. */
	month: string;
	/** Months between them; 0 for just once. */
	every: number;
	/** How many there are; null to go on until the loan is paid off. */
	times: number | null;
	/** What the bank charges for each; null for the most the law allows. */
	fee: number | null;
}

/** What's saved about a loan. One that's in Schedules has a record only once something is added to it. */
export interface LoanRecord {
	id: string;
	name: string;
	fee: Fee;
	/** What was borrowed at first; null when the table starts later and nobody filled it in. */
	borrowed: number | null;
	/** The yearly rate, for a schedule that doesn't say which part is interest; 0.02 is 2%. */
	rate: number | null;
	extras: Extra[];
	keep: Keep;
	/** Left out of the report, for one in Schedules that isn't a loan or needn't be seen. */
	hidden: boolean;
	/** What was owed just before the first payment in `payments`. */
	opening: number;
	/** The lender's own table from Excel, by date; empty for a loan that's only in Schedules. */
	payments: Payment[];
	/** Where the table came from, so a newer one updates this loan, and Schedules' import finds it. */
	file: string;
	sheet: string;
	createdAt: number;
}

/** The one amount a schedule has of each payment, when the rest has to come from the rate. */
export interface PartialSchedule {
	role: "total" | "capital";
	rows: { date: string; amount: number }[];
}

/** A loan as it's shown: its schedule where there is one, with the table's history before that. */
export interface Loan extends LoanRecord {
	scheduled: boolean;
	partial: PartialSchedule | null;
}
