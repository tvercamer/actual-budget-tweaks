/** Which way the money goes, seen from the account. "file" keeps the sign each amount has. */
export type Direction = "out" | "in" | "file";

/** A dated amount from the file, in minor units and with the account's sign. */
export interface Row {
	date: string;
	amount: number;
}

/** A row that has its own one-time schedule in Actual. */
export interface Entry extends Row {
	scheduleId: string;
}

/** One column of one worksheet, scheduled in one account. */
export interface Plan {
	id: string;
	name: string;
	file: string;
	sheet: string;
	dateColumn: string;
	amountColumn: string;
	direction: Direction;
	accountId: string;
	payeeId: string | null;
	categoryId: string | null;
	/** Matches amounts that are about the same, as Actual's "is approximately" does. */
	approximate: boolean;
	/** Actual adds the transaction itself on the day. */
	post: boolean;
	/** Rows up to this day are scheduled; empty for all of them. */
	until: string;
	rows: Row[];
	entries: Entry[];
	createdAt: number;
}
