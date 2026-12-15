import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { SourceTextModule } from "node:vm";
import { deflateRawSync } from "node:zlib";

async function load(file) {
	const source = await readFile(
		new URL(`../src/features/workflows/enhanced-schedules/lib/${file}`, import.meta.url),
		"utf8",
	);
	const module = new SourceTextModule(stripTypeScriptTypes(source));
	await module.link(() => {
		throw new Error(`${file} should have no imports`);
	});
	await module.evaluate();
	return module.namespace;
}

const { readWorkbook } = await load("xlsx.ts");
const { amountColumns, guessDateColumn, readAmount, readDate, readRows, toTable } =
	await load("table.ts");
const { addMonths, changesFor, overlapping, planJson, planKey, readPlans, scheduleNames } =
	await load("plans.ts");

/** A zip of the given files, as Excel writes them (checksums aren't read, so they stay zero). */
function zip(files) {
	const parts = [];
	const directory = [];
	let offset = 0;
	for (const [name, text] of Object.entries(files)) {
		const data = deflateRawSync(Buffer.from(text));
		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(name.length, 26);
		const entry = Buffer.alloc(46);
		entry.writeUInt32LE(0x02014b50, 0);
		entry.writeUInt16LE(8, 10);
		entry.writeUInt32LE(data.length, 20);
		entry.writeUInt16LE(name.length, 28);
		entry.writeUInt32LE(offset, 42);
		parts.push(local, Buffer.from(name), data);
		directory.push(entry, Buffer.from(name));
		offset += 30 + name.length + data.length;
	}
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(Object.keys(files).length, 10);
	end.writeUInt32LE(offset, 16);
	return new Uint8Array(Buffer.concat([...parts, ...directory, end])).buffer;
}

const sheet = (rows) => `<worksheet><sheetData>${rows}</sheetData></worksheet>`;
const WORKBOOK = zip({
	"xl/workbook.xml": `<workbook><workbookPr/><sheets><sheet name="Totals" r:id="rId1"/><sheet name="Loan &amp; co" r:id="rId2"/><sheet name="Old" state="hidden" r:id="rId1"/></sheets></workbook>`,
	"xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Target="/xl/worksheets/sheet2.xml" Id="rId2"/></Relationships>`,
	"xl/sharedStrings.xml": `<sst><si><t>Datum</t></si><si><r><t>Kapi</t></r><r><t>taal</t></r></si><si><t>Te betalen</t></si></sst>`,
	"xl/worksheets/sheet1.xml": sheet(
		`<row r="2"><c r="B2" t="s"><v>2</v></c><c r="C2"><f>1+1</f><v>2</v></c></row>`,
	),
	"xl/worksheets/sheet2.xml": sheet(
		`<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="1"/><c r="C1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>` +
			`<row r="2"><c r="A2" s="1"><v>46356</v></c><c r="C2"><v>100.10000000000001</v></c><c r="D2"><v>150</v></c></row>` +
			`<row r="3"><c r="A3" s="1"><v>46387</v></c><c r="C3"><v>101.2</v></c><c r="D3"><v>150</v></c></row>` +
			`<row r="4"><c r="A4" s="1"><v>46418</v></c><c r="C4"><v>102.3</v></c><c r="D4"><v>0</v></c></row>` +
			`<row r="5"><c r="C5"><v>303.6</v></c><c r="D5"><v>300</v></c></row>`,
	),
});

const { sheets, date1904 } = await readWorkbook(WORKBOOK);
const table = toTable(sheets[1].rows);
const read = (amount, options) =>
	readRows(table, {
		date: 0,
		amount,
		direction: "out",
		today: "2026-12-15",
		toMinor: (value) => Math.round(value * 100),
		date1904,
		dayFirst: true,
		...options,
	});
const plain = (value) => JSON.parse(JSON.stringify(value));

test("reads the visible sheets and finds their tables", async () => {
	assert.deepEqual(
		sheets.map(({ name }) => name),
		["Totals", "Loan & co"],
	);
	assert.equal(toTable(sheets[0].rows), null);
	assert.deepEqual(plain(table.columns), [
		{ index: 0, name: "Datum" },
		{ index: 2, name: "Kapitaal" },
		{ index: 3, name: "Te betalen" },
	]);
	const date = guessDateColumn(table);
	assert.equal(date.name, "Datum");
	assert.deepEqual(
		plain(amountColumns(table, date)).map(({ name }) => name),
		["Kapitaal", "Te betalen"],
	);
	await assert.rejects(readWorkbook(new TextEncoder().encode("a;b;c").buffer));
});

test("past rows are ignored, and what can't be used is counted", () => {
	assert.deepEqual(plain(read(2)), {
		rows: [
			{ date: "2026-12-31", amount: -10120 },
			{ date: "2027-01-31", amount: -10230 },
		],
		past: 1,
		empty: 0,
		undated: 1,
	});
	assert.equal(read(3).empty, 1);
	assert.equal(read(2, { direction: "in" }).rows[0].amount, 10120);
	assert.equal(read(2, { today: "2026-12-31" }).rows.length, 2, "a payment today isn't past");
});

test("dates and amounts written as text", () => {
	const european = { date1904: false, dayFirst: true };
	assert.equal(readDate("31/12/2026", european), "2026-12-31");
	assert.equal(readDate("12/31/2026", { ...european, dayFirst: false }), "2026-12-31");
	assert.equal(readDate("31/02/2026", european), null);
	assert.equal(readDate("2026-12-31T00:00:00", european), "2026-12-31");
	assert.equal(readDate(46387 - 1462, { ...european, date1904: true }), "2026-12-31");
	assert.equal(readDate(862.94, european), null);
	assert.equal(readAmount("€ 1.234,56"), 1234.56);
	assert.equal(readAmount("1,234.56"), 1234.56);
	assert.equal(readAmount("1.234"), 1234);
	assert.equal(readAmount("-12,5"), -12.5);
	assert.equal(readAmount("n/a"), null);
});

test("a month later keeps to the month's end", () => {
	assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
	assert.equal(addMonths("2026-12-15", 12), "2027-12-15");
});

const plan = {
	id: "p1",
	name: "Loan",
	file: "loan.xlsx",
	sheet: "Loan",
	dateColumn: "Datum",
	amountColumn: "Kapitaal",
	direction: "in",
	accountId: "a1",
	payeeId: null,
	categoryId: null,
	approximate: false,
	post: true,
	until: "2027-01-31",
	rows: [
		{ date: "2026-12-31", amount: 100 },
		{ date: "2027-01-31", amount: 200 },
		{ date: "2027-02-28", amount: 300 },
	],
	entries: [],
	createdAt: 1,
};
const diff = (next, saved, live) => {
	let id = 0;
	return plain(
		changesFor(next, saved, {
			today: "2026-12-15",
			live: new Set(live),
			newId: () => `new${++id}`,
		}),
	);
};
const ids = (entries) => entries.map(({ scheduleId }) => scheduleId);

test("importing again only changes what's different", () => {
	assert.deepEqual(ids(diff(plan, null, []).create), ["new1", "new2"]);
	const saved = {
		...plan,
		entries: [
			{ date: "2026-11-30", amount: 90, scheduleId: "past" },
			{ date: "2026-12-31", amount: 100, scheduleId: "s1" },
			{ date: "2027-01-31", amount: 200, scheduleId: "s2" },
		],
	};
	const live = ["past", "s1", "s2"];
	const same = diff(plan, saved, live);
	assert.deepEqual([same.create, same.update, same.remove], [[], [], []]);
	assert.deepEqual(ids(same.entries), live);

	const longer = diff({ ...plan, until: "" }, saved, live);
	assert.deepEqual(longer.create, [{ date: "2027-02-28", amount: 300, scheduleId: "new1" }]);

	const corrected = { ...plan, rows: [{ date: "2026-12-31", amount: 111 }] };
	const changed = diff(corrected, saved, live);
	assert.deepEqual(changed.update, [{ date: "2026-12-31", amount: 111, scheduleId: "s1" }]);
	assert.deepEqual(ids(changed.remove), ["s2"]);

	assert.deepEqual(ids(diff({ ...plan, categoryId: "c" }, saved, live).update), ["s1", "s2"]);
	assert.deepEqual(ids(diff(plan, saved, ["s1"]).create), ["new1"], "a deleted one is made again");
});

test("plans survive being saved, and broken ones are dropped", () => {
	const saved = { ...plan, entries: [{ date: "2026-12-31", amount: 100, scheduleId: "s1" }] };
	const prefs = {
		[planKey("p1")]: planJson(saved),
		[planKey("gone")]: null,
		[planKey("broken")]: "{",
		other: "1",
	};
	assert.deepEqual(plain(readPlans(prefs)), [saved]);
});

test("two payments on one day get their own schedule names", () => {
	const entries = ["s1", "s2"].map((scheduleId) => ({ date: "2026-12-31", amount: 1, scheduleId }));
	assert.deepEqual(
		[...scheduleNames(plan, entries).values()],
		["Loan 2026-12-31", "Loan 2026-12-31 (2)"],
	);
});

test("finds the schedules that expect the same payment", () => {
	const schedule = (id, _amount, _amountOp, rest) => ({
		id,
		_account: "a1",
		_amount,
		_amountOp,
		_date: { frequency: "monthly" },
		...rest,
	});
	const found = overlapping(
		[
			schedule("range", { num1: 50, num2: 150 }, "isbetween"),
			schedule("near", 95, "isapprox"),
			schedule("other amount", 95, "is"),
			schedule("other account", 100, "is", { _account: "a2" }),
			schedule("done", 100, "is", { completed: true }),
			schedule("own", 100, "is"),
			schedule("once, same day", 100, "is", { _date: "2026-12-30" }),
			schedule("once, other day", 100, "is", { _date: "2026-11-30" }),
		],
		{ accountId: "a1", rows: [{ date: "2026-12-31", amount: 100 }], own: new Set(["own"]) },
	);
	assert.deepEqual(
		found.map(({ id }) => id),
		["range", "near", "once, same day"],
	);
});
