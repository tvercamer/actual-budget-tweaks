import type { Direction, Row } from "./types";
import type { Cell } from "./xlsx";

/** Finds the table on a worksheet, and turns two of its columns into dated amounts. */

export interface Column {
	index: number;
	name: string;
}

export interface Table {
	columns: Column[];
	rows: Cell[][];
}

const isText = (cell: Cell | undefined) => typeof cell === "string" && !!cell.trim();
const isEmpty = (cell: Cell | undefined) => cell == null || cell === "";

/** The table under the first row of only headings, or null when the sheet has none. */
export function toTable(sheet: Cell[][]): Table | null {
	const at = sheet.findIndex(
		(row, i) =>
			row.filter(isText).length >= 2 &&
			row.every((cell) => isEmpty(cell) || isText(cell)) &&
			sheet[i + 1]?.some((cell) => !isEmpty(cell)),
	);
	if (at < 0) {
		return null;
	}
	const seen = new Map<string, number>();
	const columns = sheet[at].flatMap((cell, index): Column[] => {
		if (!isText(cell)) {
			return [];
		}
		const name = String(cell).trim();
		const count = (seen.get(name) ?? 0) + 1;
		seen.set(name, count);
		return [{ index, name: count > 1 ? `${name} (${count})` : name }];
	});
	return { columns, rows: sheet.slice(at + 1) };
}

const DAY = 86_400_000;

/** A real day as YYYY-MM-DD, or null: 31 February would otherwise become a day in March. */
function toIso(year: number, month: number, day: number): string | null {
	const date = new Date(Date.UTC(year, month - 1, day));
	const real = date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
	return real && year >= 1900 && year < 2200 ? date.toISOString().slice(0, 10) : null;
}

/** A cell's day: Excel counts days, but a date can also be written as text. */
export function readDate(
	cell: Cell | undefined,
	{ date1904, dayFirst }: { date1904: boolean; dayFirst: boolean },
): string | null {
	if (typeof cell === "number") {
		const days = Math.floor(cell) + (date1904 ? 1462 : 0);
		// Between 1950 and 2199, so an amount isn't taken for a date.
		return days >= 18_264 && days <= 109_574
			? new Date(Date.UTC(1899, 11, 30) + days * DAY).toISOString().slice(0, 10)
			: null;
	}
	if (typeof cell !== "string") {
		return null;
	}
	const text = cell.trim();
	const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ]|$)/.exec(text);
	if (iso) {
		return toIso(Number(iso[1]), Number(iso[2]), Number(iso[3]));
	}
	const written = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
	if (!written) {
		return null;
	}
	const [first, second, year] = written.slice(1).map(Number);
	return dayFirst ? toIso(year, second, first) : toIso(year, first, second);
}

/** A cell's amount in whole units. In text, the last mark is the decimal one unless 3 digits follow. */
export function readAmount(cell: Cell | undefined): number | null {
	if (typeof cell === "number") {
		return cell;
	}
	if (typeof cell !== "string") {
		return null;
	}
	const text = cell.replace(/[^\d.,()+−-]/g, "");
	const negative = /^[-−(]/.test(text) || /[-−]$/.test(text);
	const digits = text.replace(/[()+−-]/g, "");
	const mark = Math.max(digits.lastIndexOf("."), digits.lastIndexOf(","));
	const decimals = mark < 0 ? 0 : digits.length - mark - 1;
	const plain =
		mark >= 0 && decimals !== 3
			? `${digits.slice(0, mark).replace(/[.,]/g, "")}.${digits.slice(mark + 1)}`
			: digits.replace(/[.,]/g, "");
	return /\d/.test(plain) ? (negative ? -1 : 1) * Number(plain) : null;
}

/** The column most likely to hold the dates: by name, or else by what's in it. */
export function guessDateColumn({ columns, rows }: Table): Column | undefined {
	const sample = rows.slice(0, 10);
	const dated = columns.filter(({ index }) => {
		const filled = sample.map((row) => row[index]).filter((cell) => !isEmpty(cell));
		return (
			filled.length > 0 &&
			filled.every(
				(cell) =>
					(typeof cell !== "number" || Number.isInteger(cell)) &&
					readDate(cell, { date1904: false, dayFirst: true }) !== null,
			)
		);
	});
	return dated.find(({ name }) => /dat(e|um)|day|dag/i.test(name)) ?? dated[0];
}

/** The columns with amounts in them, dates left out. */
export const amountColumns = ({ columns, rows }: Table, date?: Column): Column[] =>
	columns.filter(
		({ index }) => index !== date?.index && rows.some((row) => readAmount(row[index]) !== null),
	);

export interface ReadRows {
	/** From today on, by date. */
	rows: Row[];
	past: number;
	/** Without an amount, or with zero. */
	empty: number;
	/** With an amount, but no date that can be read. */
	undated: number;
}

export function readRows(
	table: Table,
	options: {
		date: number;
		amount: number;
		direction: Direction;
		today: string;
		toMinor: (amount: number) => number;
		date1904: boolean;
		dayFirst: boolean;
	},
): ReadRows {
	const result: ReadRows = { rows: [], past: 0, empty: 0, undated: 0 };
	for (const cells of table.rows) {
		if (isEmpty(cells[options.date]) && isEmpty(cells[options.amount])) {
			continue;
		}
		const value = options.toMinor(readAmount(cells[options.amount]) ?? 0);
		const date = readDate(cells[options.date], options);
		if (!value) {
			result.empty++;
		} else if (!date) {
			result.undated++;
		} else if (date < options.today) {
			result.past++;
		} else {
			const size = Math.abs(value);
			const amount =
				options.direction === "file" ? value : options.direction === "in" ? size : -size;
			result.rows.push({ date, amount });
		}
	}
	result.rows.sort((a, b) => a.date.localeCompare(b.date));
	return result;
}
