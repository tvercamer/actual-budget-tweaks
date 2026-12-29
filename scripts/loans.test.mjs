import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { SourceTextModule } from "node:vm";

const WORKFLOWS = new URL("../src/features/workflows/", import.meta.url);

const modules = new Map();
/** A module with what it imports; "./x" is beside the file, "@features/…" from the features. */
async function open(url) {
	if (!modules.has(url.href)) {
		const source = await readFile(url, "utf8");
		const module = new SourceTextModule(stripTypeScriptTypes(source), { identifier: url.href });
		modules.set(url.href, module);
	}
	return modules.get(url.href);
}
async function load(file) {
	const module = await open(new URL(file, WORKFLOWS));
	if (module.status === "unlinked") {
		await module.link((name, from) =>
			open(
				name.startsWith("@")
					? new URL(`${name.replace("@features/workflows/", "")}.ts`, WORKFLOWS)
					: new URL(`${name}.ts`, from.identifier),
			),
		);
	}
	await module.evaluate();
	return module.namespace;
}

const {
	byYear,
	crowdedYear,
	dueWith,
	isSmall,
	linesOf,
	maximumFee,
	monthsBetween,
	planWith,
	repayEarly,
	splitAt,
	statusOf,
	yearlyRate,
} = await load("loans/lib/repay.ts");
const { loanJson, loanKey, readLoans } = await load("loans/lib/records.ts");
const { combine, guessColumns, loansInPlans, readLoanTable } = await load("loans/lib/tables.ts");

/** Without the other realm's prototypes, which deepEqual minds. */
const plain = (value) => JSON.parse(JSON.stringify(value));
const total = (payments, key) => payments.reduce((sum, payment) => sum + payment[key], 0);
const lastDay = (i) => new Date(Date.UTC(2020, i + 1, 0)).toISOString().slice(0, 10);

/** A table as a Belgian lender makes it: a monthly rate of (1 + yearly)^(1/12) - 1. */
function table({ borrowed, yearly, months, capitalAt }) {
	const rate = (1 + yearly) ** (1 / 12) - 1;
	const fixed = (borrowed * rate) / (1 - (1 + rate) ** -months);
	let owed = borrowed;
	return Array.from({ length: months }, (_, i) => {
		const interest = Math.round(owed * rate);
		const capital =
			i === months - 1 ? owed : Math.round(capitalAt ? capitalAt(i) : fixed - interest);
		owed -= capital;
		return { date: lastDay(i), interest, capital };
	});
}

// One payment for the whole term, and one that rises: its capital goes up by the same each month.
const annuity = table({ borrowed: 240_000_00, yearly: 0.0275, months: 300 });
const rising = table({
	borrowed: 210_000_00,
	yearly: 0.0225,
	months: 252,
	capitalAt: (i) => 613_71 + i * 1_75,
});
const loan = (payments, changes = {}) => ({
	id: "a",
	name: "House",
	fee: "mortgage",
	borrowed: total(payments, "capital"),
	rate: null,
	extras: [],
	keep: "payment",
	hidden: false,
	opening: total(payments, "capital"),
	payments,
	file: "loans.xlsx",
	sheet: "House",
	createdAt: 1,
	...changes,
});

test("a loan's status comes from its table", () => {
	const status = statusOf(loan(annuity), "2024-12-31");
	assert.equal(status.past.length, 60);
	assert.equal(status.left.length, 240);
	assert.equal(status.owed + status.capitalPaid, 240_000_00);
	assert.equal(status.interestPaid + status.interestLeft, total(annuity, "interest"));
	assert.equal(status.remainder, 0);
	assert.equal(status.rate.toFixed(5), "0.02750");
	assert.equal(statusOf(loan(annuity), "2024-12-30").past.length, 59);
	const done = statusOf(loan(annuity), "2060-01-01");
	assert.deepEqual([done.left.length, done.owed, done.rate], [0, 0, 0]);
});

test("the yearly rate is the lender's, for any time between payments", () => {
	assert.equal(yearlyRate(210_000_00, rising).toFixed(5), "0.02250");
	const quarterly = Array.from({ length: 8 }, (_, i) => ({
		date: lastDay(i * 3),
		interest: Math.round(100_000_00 * (1.04 ** 0.25 - 1)),
		capital: 0,
	}));
	assert.equal(yearlyRate(100_000_00, quarterly).toFixed(5), "0.04000");
});

test("months count month ends as whole ones", () => {
	assert.equal(monthsBetween("2026-12-31", "2027-02-28"), 2);
	assert.equal(monthsBetween("2026-12-15", "2027-02-14"), 1);
	assert.equal(monthsBetween("2026-12-29", "2041-03-31"), 171);
});

for (const [name, payments] of [
	["a fixed payment", annuity],
	["a rising payment", rising],
]) {
	const { left, owed } = statusOf(loan(payments), "2026-12-29");

	test(`${name}: repaying nothing gives the same table`, () => {
		for (const keep of ["payment", "end"]) {
			const plan = repayEarly(left, [{ index: 0, amount: 0 }], keep);
			assert.deepEqual(plan.lines, left);
			assert.equal(plan.saved, 0);
		}
	});

	test(`${name}: the same payments end sooner`, () => {
		const plan = repayEarly(left, [{ index: 2, amount: 20_000_00 }], "payment");
		assert.deepEqual(plan.lines.slice(0, 2), left.slice(0, 2));
		assert.ok(plan.end < left.at(-1).date);
		assert.deepEqual(plain(plan.early), [{ date: left[2].date, index: 2, amount: 20_000_00 }]);
		assert.equal(plan.lines.at(-1).balance, 0);
		assert.equal(total(plan.lines, "capital") + 20_000_00, owed);
		// Every payment but the last is what the table had.
		plan.lines.slice(0, -1).forEach((line, i) => {
			assert.equal(line.interest + line.capital, left[i].interest + left[i].capital);
		});
	});

	test(`${name}: the same end date makes payments smaller`, () => {
		const plan = repayEarly(left, [{ index: 2, amount: 20_000_00 }], "end");
		assert.equal(plan.lines.length, left.length);
		assert.equal(plan.end, left.at(-1).date);
		assert.equal(plan.lines.at(-1).balance, 0);
		assert.equal(total(plan.lines, "capital") + 20_000_00, owed);
		// All in proportion to what's still owed, so a payment that rises keeps rising.
		const share = plan.lines[2].balance / left[2].balance;
		plan.lines.slice(3).forEach((line, i) => {
			const was = left[i + 3];
			assert.ok(Math.abs(line.interest + line.capital - share * (was.interest + was.capital)) <= 2);
		});
		assert.ok(repayEarly(left, [{ index: 2, amount: 20_000_00 }], "payment").saved > plan.saved);
	});

	test(`${name}: repaying everything ends it there`, () => {
		for (const keep of ["payment", "end"]) {
			const plan = repayEarly(left, [{ index: 5, amount: 900_000_00 }], keep);
			assert.equal(plan.lines.length, 6);
			assert.equal(plan.interest, total(left.slice(0, 6), "interest"));
		}
	});
}

test("the new payment of a fixed one is what the formula gives", () => {
	const { left } = statusOf(loan(annuity), "2026-12-29");
	const plan = repayEarly(left, [{ index: 0, amount: 25_000_00 }], "end");
	const rate = 1.0275 ** (1 / 12) - 1;
	const owed = left[0].balance - 25_000_00;
	const payment = (owed * rate) / (1 - (1 + rate) ** -(left.length - 1));
	assert.ok(Math.abs(plan.lines[1].interest + plan.lines[1].capital - payment) <= 2);
});

test("a rate that's revised in the table is followed", () => {
	const payments = [
		{ date: "2027-01-31", interest: 100_00, capital: 100_00 },
		{ date: "2027-02-28", interest: 99_00, capital: 100_00 },
		// Twice the rate from here on.
		{ date: "2027-03-31", interest: 196_00, capital: 9_800_00 },
	];
	const left = linesOf(10_000_00, payments);
	const plan = repayEarly(left, [{ index: 0, amount: 4_950_00 }], "end");
	assert.deepEqual(
		plan.lines.map((line) => line.interest),
		[100_00, 49_50, 98_00],
	);
});

test("the fee is at most what the law allows", () => {
	const { left } = statusOf(loan(annuity), "2026-12-29");
	const rate = 1.0275 ** (1 / 12) - 1;
	const fee = (kind, index, amount) => maximumFee(kind, { left, index, amount });
	assert.ok(Math.abs(fee("mortgage", 0, 10_000_00) - 10_000_00 * rate * 3) <= 1);
	assert.equal(fee("none", 0, 10_000_00), 0);
	assert.equal(fee("consumer", 0, 10_000_00), 100_00);
	// A year or less to go: 0.5%, and never more than the interest that's left.
	assert.equal(fee("consumer", left.length - 13, 1_000_00), 5_00);
	assert.ok(fee("consumer", left.length - 2, 900_00) < 4_50);
	assert.equal(fee("mortgage", left.length - 1, 1_00), 0);
});

test("a home loan's small repayments can be limited to one a year", () => {
	assert.ok(isSmall(loan(annuity), 23_999_99));
	assert.ok(!isSmall(loan(annuity), 24_000_00));
	assert.ok(!isSmall(loan(annuity, { fee: "consumer" }), 1_00));
});

test("payments add up per year", () => {
	const years = byYear(linesOf(240_000_00, annuity));
	assert.equal(years.length, 25);
	assert.equal(years[0].count, 12);
	assert.equal(years.at(-1).balance, 0);
	assert.equal(total(years, "capital"), 240_000_00);
});

test("loans are saved and read back, and broken ones are left out", () => {
	const extras = [{ amount: 5_000_00, month: "2027-01", every: 12, times: null, fee: 0 }];
	const saved = loan(annuity.slice(0, 3), { borrowed: null, extras, keep: "end", rate: 0.02 });
	const prefs = {
		[loanKey("a")]: loanJson(saved),
		[loanKey("b")]: "{",
		[loanKey("c")]: JSON.stringify({
			opening: 1,
			payments: [["2026-01-01", 1, 1]],
		}),
		[loanKey("d")]: null,
		"abt-insurance:policy:a": "{}",
	};
	assert.deepEqual(plain(readLoans(prefs)), [saved]);
});

const options = {
	toMinor: (amount) => Math.round(amount * 100),
	date1904: false,
	dayFirst: true,
};
const HEADINGS = ["Datum", "Interest", "Kapitaal", "Te betalen", "Openstaand"];
const sheet = (rows, names = HEADINGS) => ({
	columns: names.map((name, index) => ({ index, name })),
	rows,
});

test("a table's columns are found by their names", () => {
	const row = ["31/01/2027", 1, 2, 3, 4];
	assert.deepEqual(
		{ ...guessColumns(sheet([row])) },
		{
			date: "Datum",
			interest: "Interest",
			capital: "Kapitaal",
			balance: "Openstaand",
		},
	);
	const french = ["Date", "Taux d'intérêt", "Intérêts", "Capital restant dû", "Capital"];
	assert.deepEqual(
		{ ...guessColumns(sheet([row], french)) },
		{
			date: "Date",
			interest: "Intérêts",
			capital: "Capital",
			balance: "Capital restant dû",
		},
	);
});

test("the balance can be the one before or after each payment", () => {
	const payments = annuity.slice(-4);
	const opening = total(payments, "capital");
	const lines = linesOf(opening, payments);
	const read = (balanceOf) => {
		const source = sheet([
			...lines.map((line) => [
				line.date,
				line.interest / 100,
				line.capital / 100,
				(line.interest + line.capital) / 100,
				balanceOf(line) / 100,
			]),
			["Totaal", 10, 20, 30, null],
		]);
		return readLoanTable(source, guessColumns(source), options);
	};
	for (const result of [
		read((line) => line.balance),
		read((line) => line.balance + line.capital),
	]) {
		assert.equal(result.opening, opening);
		assert.equal(result.mismatches, 0);
		assert.equal(result.undated, 1);
		assert.deepEqual(JSON.parse(JSON.stringify(result.payments)), payments);
	}
	assert.ok(read(() => 5_00).mismatches > 0);
	// What the last payment in the table leaves open isn't forgotten.
	assert.equal(read((line) => line.balance + 1_000_00).opening, opening + 1_000_00);
});

const extra = (changes) => ({
	amount: 5_000_00,
	month: "2027-03",
	every: 12,
	times: null,
	fee: null,
	...changes,
});

test("a repeated early repayment falls due with the right payments", () => {
	const { left } = statusOf(loan(annuity), "2026-12-29");
	const due = (changes) => dueWith(left, extra(changes)).map((i) => left[i].date.slice(0, 7));
	assert.deepEqual(due({ every: 0 }), ["2027-03"]);
	assert.deepEqual(due({ times: 3 }), ["2027-03", "2028-03", "2029-03"]);
	// Until the last payment but one: nothing is left after the last.
	assert.equal(due({}).length, 18);
	// Ones that are past aren't made up for, but do count.
	assert.deepEqual(due({ month: "2025-06", times: 3 }), ["2027-06"]);
	assert.deepEqual(due({ month: "2025-06", every: 0 }), []);
	const quarterly = left.filter((_, i) => i % 3 === 0);
	assert.equal(quarterly[dueWith(quarterly, extra({ month: "2027-02" }))[0]].date, "2027-03-31");
});

for (const [name, payments] of [
	["a fixed payment", annuity],
	["a rising payment", rising],
]) {
	const { left, owed } = statusOf(loan(payments), "2026-12-29");

	test(`${name}: 5,000 every year adds up, whichever stays the same`, () => {
		for (const keep of ["payment", "end"]) {
			const plan = planWith(left, [extra()], keep, "mortgage");
			assert.ok(plan.early.length > 8);
			assert.equal(total(plan.lines, "capital") + total(plan.early, "amount"), owed);
			assert.equal(plan.lines.at(-1).balance, 0);
			assert.equal(plan.fees, total(plan.early, "fee"));
			assert.equal(plan.early[1].date, "2028-03-31");
			const once = planWith(left, [extra({ every: 0 })], keep, "mortgage");
			assert.ok(plan.saved > once.saved && plan.end <= once.end);
			// Each line's interest is still the lender's rate on what was owed.
			let before = owed;
			plan.lines.forEach((line, i) => {
				const was = i ? left[i - 1].balance : owed;
				assert.ok(Math.abs(line.interest - (before * left[i].interest) / was) <= 0.5);
				before = line.balance;
			});
		}
		// Smaller payments go down again after every one of them.
		const plan = planWith(left, [extra({ times: 2 })], "end", "mortgage");
		const paid = (i) => plan.lines[i].interest + plan.lines[i].capital;
		const [first, second] = plan.early.map(({ index }) => index);
		assert.ok(paid(first) > paid(first + 1) && paid(second) > paid(second + 1));
		assert.equal(plan.lines.length, left.length);
	});
}

test("several early repayments go together, also in one month", () => {
	const { left } = statusOf(loan(annuity), "2026-12-29");
	const both = planWith(
		left,
		[extra({ month: "2027-06", every: 0 }), extra({ every: 0 }), extra({ every: 0, fee: 25_00 })],
		"payment",
		"mortgage",
	);
	assert.deepEqual(plain(both.early.map(({ date }) => date)), [
		"2027-03-31",
		"2027-03-31",
		"2027-06-30",
	]);
	assert.equal(both.early[1].fee, 25_00);
	const one = planWith(
		left,
		[extra({ month: "2027-06", every: 0 }), extra({ every: 0, amount: 10_000_00 })],
		"payment",
		"none",
	);
	assert.deepEqual(plain(both.lines), plain(one.lines));
	assert.equal(one.fees, 0);
	// More than is owed: the first ends it and the rest never happens.
	const all = planWith(left, [extra({ amount: 900_000_00 })], "end", "mortgage");
	assert.deepEqual([all.early.length, all.early[0].amount], [1, left[3].balance]);
	assert.deepEqual(plain(planWith(left, [], "end", "mortgage").lines), plain(left));
});

test("a consumer loan's fee looks at what the ones before it left", () => {
	const { left } = statusOf(loan(annuity), "2026-12-29");
	const { early } = planWith(left, [extra({ amount: 48_000_00, times: 9 })], "payment", "consumer");
	assert.equal(early[0].fee, 480_00);
	// By then the loan ends within a year, though the lender's own table goes on for long.
	assert.ok(early.at(-1).fee <= early.at(-1).amount * 0.005 + 1);
});

test("a second small one in a year is noticed", () => {
	const early = (...dates) => dates.map((date) => ({ date, amount: 5_000_00 }));
	assert.equal(crowdedYear(loan(annuity), early("2027-03-31", "2028-03-31")), null);
	assert.equal(crowdedYear(loan(annuity), early("2027-03-31", "2028-03-31", "2028-06-30")), "2028");
	assert.equal(
		crowdedYear(loan(annuity, { fee: "none" }), early("2028-03-31", "2028-06-30")),
		null,
	);
});

for (const [name, payments, yearly] of [
	["a fixed payment", annuity, 0.0275],
	["a rising payment", rising, 0.0225],
]) {
	test(`${name}: the rate splits a schedule that has only one amount`, () => {
		const { left, owed } = statusOf(loan(payments), "2026-12-29");
		const rows = (amount) => left.map((line) => ({ date: line.date, amount: amount(line) }));
		const totals = splitAt(yearly, { role: "total", rows: rows((l) => l.interest + l.capital) });
		assert.ok(Math.abs(total(totals, "capital") - owed) <= 10);
		const capital = splitAt(yearly, { role: "capital", rows: rows((l) => l.capital) });
		assert.equal(total(capital, "capital"), owed);
		for (const split of [totals, capital]) {
			split.forEach((line, i) => {
				// The last one takes up the cents that rounding left.
				assert.ok(Math.abs(line.interest - left[i].interest) <= 10);
				assert.ok(Math.abs(line.capital - left[i].capital) <= 10);
			});
		}
		totals.forEach((line, i) => {
			assert.equal(line.interest + line.capital, left[i].interest + left[i].capital);
		});
	});
}

const plan = (amountColumn, rows, changes = {}) => ({
	id: amountColumn,
	name: `House ${amountColumn}`,
	file: "loans.xlsx",
	sheet: "House",
	amountColumn,
	rows,
	entries: [],
	createdAt: 1,
	...changes,
});
const interest = plan("Interest", [
	{ date: "2027-01-31", amount: -20 },
	{ date: "2027-02-28", amount: -10 },
]);
// Imported a month before the other, and into the loan's own account.
const capital = plan("Kapitaal", [
	{ date: "2026-12-31", amount: 90 },
	{ date: "2027-01-31", amount: 100 },
	{ date: "2027-02-28", amount: 110 },
]);
const paid = plan("Te betalen", [
	{ date: "2027-01-31", amount: -120 },
	{ date: "2027-02-28", amount: -120 },
]);
const PAYMENTS = [
	{ date: "2027-01-31", interest: 20, capital: 100 },
	{ date: "2027-02-28", interest: 10, capital: 110 },
];

test("any two of interest, capital and payment in Schedules make a loan", () => {
	for (const plans of [
		[interest, capital],
		[capital, paid],
		[paid, interest],
		[interest, capital, paid],
		// One of them was imported again, from a file with another name.
		[{ ...paid, file: "2027.xlsx" }, capital],
	]) {
		const found = loansInPlans([...plans, plan("Interest", [], { sheet: "Car" })]);
		assert.equal(found.length, 1);
		assert.deepEqual([found[0].sheet, found[0].partial], ["House", null]);
		assert.deepEqual(plain(found[0].payments), PAYMENTS);
	}
	assert.equal(loansInPlans([interest]).length, 0);
});

test("payments that were made stay when a new table is imported in Schedules", () => {
	const made = { date: "2026-12-31", scheduleId: "x" };
	const [found] = loansInPlans([
		{ ...interest, entries: [{ ...made, amount: -30 }] },
		{ ...capital, rows: capital.rows.slice(1), entries: [{ ...made, amount: 90 }] },
	]);
	assert.deepEqual(plain(found.payments), [
		{ date: "2026-12-31", interest: 30, capital: 90 },
		...PAYMENTS,
	]);
});

test("a schedule of only the payments waits for the rate, if it looks like a loan", () => {
	const lone = (changes) => loansInPlans([{ ...paid, ...changes }]);
	assert.deepEqual(plain(lone({})[0].partial), {
		role: "total",
		rows: PAYMENTS.map(({ date }) => ({ date, amount: 120 })),
	});
	const rent = { name: "Rent", file: "rent.xlsx", sheet: "2027" };
	assert.equal(lone(rent).length, 0);
	assert.equal(lone({ ...rent, amountColumn: "Rent" }).length, 0);
});

test("the schedule leads, and a table adds what was before it", () => {
	const table = [{ date: "2026-12-31", interest: 30, capital: 90 }, ...PAYMENTS];
	const record = loan(table, { id: "own", extras: [extra()], borrowed: 500 });
	const [both, ...others] = combine([record], [interest, capital]);
	assert.equal(others.length, 0);
	assert.deepEqual([both.id, both.scheduled, both.opening, both.borrowed], ["own", true, 300, 500]);
	assert.deepEqual(plain(both.payments), table);
	// After an early repayment the new table is imported in Schedules only.
	const newer = plan("Kapitaal", [
		{ date: "2027-01-31", amount: 60 },
		{ date: "2027-02-28", amount: 50 },
	]);
	const [followed] = combine([record], [interest, newer]);
	assert.equal(statusOf(followed, "2027-01-01").owed, 110);
	assert.equal(statusOf(followed, "2027-01-01").capitalPaid, 390);
	assert.equal(statusOf(followed, "2027-01-01").remainder, 0);
	// With only the payments in Schedules, the table has all there is to know.
	const [known] = combine([record], [paid]);
	assert.deepEqual([known.partial, known.payments.length], [null, 3]);
	// Until a newer one is imported there: that's split at the table's own rate.
	const { left, owed } = statusOf(loan(annuity), "2026-12-29");
	const totals = (lines) =>
		plan(
			"Te betalen",
			lines.map((line) => ({ date: line.date, amount: -line.interest - line.capital })),
		);
	const whole = loan(annuity);
	assert.equal(combine([whole], [totals(left)])[0].partial, null);
	const renewed = repayEarly(left, [{ index: 0, amount: 20_000_00 }], "end").lines.slice(1);
	const [newest] = combine([whole], [totals(renewed)]);
	assert.equal(newest.rate, 0.0275);
	const status = statusOf(newest, "2027-01-01");
	assert.ok(Math.abs(status.owed - (owed - left[0].capital - 20_000_00)) <= 100);
	assert.equal(status.past.length, annuity.length - renewed.length);
	const [alone] = combine([record], []);
	assert.deepEqual([alone.scheduled, alone.payments.length], [false, 3]);
	// Nothing saved yet, and then only the rate.
	const [waiting] = combine([], [paid]);
	assert.deepEqual([waiting.id, waiting.name, waiting.payments.length], ["Te betalen", "House", 0]);
	const saved = loan([], { id: "Te betalen", rate: 0.02, opening: 0, borrowed: null });
	const [split] = combine([saved], [paid]);
	assert.equal(split.payments.length, 2);
	assert.equal(split.opening, total(split.payments, "capital"));
	assert.equal(combine([saved], []).length, 0);
});
