import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";

const load = async (name) => {
	const source = await readFile(
		new URL(`../src/features/workflows/reimbursements/lib/${name}.ts`, import.meta.url),
		"utf8",
	);
	return import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(source))}`);
};
const { readReimbursements, claimKey, paymentKey, aliasKey } = await load("records");
const { settle, openByPerson, splitEqually } = await load("settle");

const PAYEES = [
	{ id: "jan", name: "Jan" },
	{ id: "an", name: "An" },
	{ id: "boss", name: "Employer" },
	{ id: "bank", name: "J PEETERS" },
];

let n = 0;
const claim = (id, payeeId, amount, extra = {}) => ({
	id,
	payeeId,
	name: PAYEES.find((payee) => payee.id === payeeId)?.name ?? payeeId,
	amount,
	description: id,
	date: "2026-12-01",
	transactionId: null,
	settled: "",
	createdAt: n++,
	...extra,
});
const payment = (id, payeeId, amount, extra = {}) => ({
	id,
	payeeId,
	payeeName: payeeId ?? "",
	amount,
	date: "2026-12-10",
	income: false,
	...extra,
});
const run = (claims, payments, { decisions = {}, aliases = {}, payees = PAYEES } = {}) => {
	const result = settle({ claims, payments: decisions, aliases }, payments, payees);
	return {
		...result,
		left: Object.fromEntries(result.claims.map((s) => [s.claim.id, s.remaining])),
		closed: result.claims.filter((s) => s.closed).map((s) => s.claim.id),
	};
};

test("a claim closes when that payee pays, and only then", () => {
	const claims = [claim("dinner", "jan", 2500), claim("taxi", "an", 1000)];
	assert.deepEqual(run(claims, []).closed, []);
	const paid = run(claims, [payment("p", "jan", 2500)]);
	assert.deepEqual(paid.closed, ["dinner"]);
	assert.equal(paid.claims[0].closed, "2026-12-10");
	assert.deepEqual(paid.questions, []);
});

test("a payment from before the expense isn't its repayment", () => {
	const early = payment("p", "jan", 2500, { date: "2026-11-30" });
	assert.deepEqual(run([claim("dinner", "jan", 2500)], [early]).closed, []);
});

test("part of it leaves the rest open, until the rest is paid", () => {
	const claims = [claim("dinner", "jan", 2500)];
	const first = payment("p1", "jan", 1000);
	assert.deepEqual(run(claims, [first]).left, { dinner: 1500 });
	const both = run(claims, [first, payment("p2", "jan", 1500, { date: "2026-12-12" })]);
	assert.deepEqual(both.closed, ["dinner"]);
	assert.equal(both.claims[0].closed, "2026-12-12");
	assert.equal(both.claims[0].parts.length, 2);
});

test("a payment goes to the claims it matches exactly, otherwise to the oldest", () => {
	const claims = [claim("a", "jan", 2000), claim("b", "jan", 3000), claim("c", "jan", 4000)];
	assert.deepEqual(run(claims, [payment("p", "jan", 3000)]).closed, ["b"]);
	assert.deepEqual(run(claims, [payment("p", "jan", 7000)]).closed, ["b", "c"]);
	assert.deepEqual(run(claims, [payment("p", "jan", 9000)]).closed, ["a", "b", "c"]);
	assert.deepEqual(run(claims, [payment("p", "jan", 2500)]).left, { a: 0, b: 2500, c: 4000 });
});

test("rounding up settles it, but much more is asked about", () => {
	const claims = [claim("dinner", "jan", 2333)];
	assert.deepEqual(run(claims, [payment("p", "jan", 2400)]).closed, ["dinner"]);
	const more = run(claims, [payment("p", "jan", 5000)]);
	assert.deepEqual(more.closed, []);
	assert.equal(more.questions[0].reason, "more");
});

test("a salary doesn't pay back what an employer owes", () => {
	const claims = [claim("train", "boss", 4500), claim("hotel", "boss", 300000)];
	const salary = payment("salary", "boss", 250000, { income: true });
	const asked = run(claims, [salary]);
	assert.deepEqual(asked.closed, []);
	assert.deepEqual(asked.left, { train: 4500, hotel: 300000 });
	assert.equal(asked.questions.length, 1);
	// The exact amount is a repayment, whatever stream it's in.
	const exact = payment("p", "boss", 4500, { income: true, date: "2026-12-20" });
	assert.deepEqual(run(claims, [salary, exact]).closed, ["train"]);
	// Nothing is asked once there's nothing left to pay back.
	assert.deepEqual(run([claims[0]], [salary, exact]).questions, []);
});

test("the same amount from someone else is asked about, for a while", () => {
	const claims = [claim("dinner", "jan", 2500)];
	const other = run(claims, [payment("p", "bank", 2500)]);
	assert.deepEqual(other.closed, []);
	assert.equal(other.questions[0].reason, "payee");
	assert.deepEqual(run(claims, [payment("p", "bank", 2600)]).questions, []);
	assert.deepEqual(run(claims, [payment("p", "bank", 2500, { income: true })]).questions, []);
	assert.deepEqual(run(claims, [payment("p", "bank", 2500, { date: "2027-06-01" })]).questions, []);
	assert.equal(run(claims, [payment("p", null, 2500)]).questions.length, 1);
});

test("what the user said about a payment holds", () => {
	const claims = [claim("dinner", "jan", 2500), claim("taxi", "an", 1000)];
	const p = payment("p", "jan", 2500);
	const ignored = run(claims, [p], { decisions: { p: [] } });
	assert.deepEqual(ignored.closed, []);
	assert.deepEqual(ignored.questions, []);
	// One payment for two people.
	const both = run(claims, [payment("p", "bank", 3500)], { decisions: { p: ["dinner", "taxi"] } });
	assert.deepEqual(both.closed, ["dinner", "taxi"]);
	assert.equal(both.unused.get("p"), 0);
	// Its claim was deleted, so it can pay back another.
	assert.deepEqual(run(claims, [p], { decisions: { p: ["gone"] } }).closed, ["dinner"]);
});

test("a payee can count as another", () => {
	const claims = [claim("dinner", "jan", 2500)];
	const paid = run(claims, [payment("p", "bank", 2500)], { aliases: { bank: "jan" } });
	assert.deepEqual(paid.closed, ["dinner"]);
	assert.equal(paid.claims[0].personName, "Jan");
});

test("claims survive their payee being merged", () => {
	const claims = [claim("dinner", "jan", 2500), claim("taxi", "bank", 1000)];
	const payees = PAYEES.filter(({ id }) => id !== "jan");
	const paid = payment("p", "bank", 2500);
	assert.equal(run(claims, [paid], { payees }).claims[0].lost, true);
	const told = run(claims, [paid], { payees, aliases: { bank: "jan" } });
	assert.deepEqual(told.closed, ["dinner"]);
	assert.equal(told.claims[0].lost, false);
	assert.equal(told.claims[0].personName, "J PEETERS");
	assert.equal(told.claims[0].person, told.claims[1].person);
	// Made again under the same name.
	const again = run(claims, [payment("p", "jan2", 2500)], {
		payees: [...payees, { id: "jan2", name: "jan" }],
	});
	assert.deepEqual(again.closed, ["dinner"]);
});

test("settled by hand waives the rest, and keeps what was paid before", () => {
	const settled = claim("dinner", "jan", 2500, { settled: "2026-12-15" });
	const later = claim("taxi", "jan", 1000, { date: "2026-12-05" });
	const result = run(
		[settled, later],
		[payment("p1", "jan", 2000), payment("p2", "jan", 1000, { date: "2026-12-20" })],
	);
	assert.deepEqual(result.closed, ["dinner", "taxi"]);
	assert.equal(result.claims[0].closed, "2026-12-15");
	assert.equal(result.claims[0].parts[0].amount, 2000);
});

test("people are listed by what they still owe", () => {
	const { claims } = run(
		[claim("a", "jan", 1000), claim("b", "an", 3000), claim("c", "jan", 500)],
		[payment("p", "jan", 500)],
	);
	assert.deepEqual(
		openByPerson(claims).map(({ name, remaining }) => [name, remaining]),
		[
			["An", 3000],
			["Jan", 1000],
		],
	);
});

test("an expense splits without losing cents", () => {
	assert.deepEqual(splitEqually(10000, 2, true), [3333, 3333]);
	assert.deepEqual(splitEqually(10000, 3, false), [3334, 3333, 3333]);
	assert.deepEqual(splitEqually(4500, 1, false), [4500]);
	assert.deepEqual(splitEqually(4500, 0, true), []);
});

test("records are read back, and broken ones skipped", () => {
	const dinner = claim("dinner", "jan", 2500);
	const { id: _, ...stored } = dinner;
	const data = readReimbursements({
		[claimKey("dinner")]: JSON.stringify(dinner),
		[claimKey("removed")]: null,
		[claimKey("broken")]: "{",
		[claimKey("free")]: JSON.stringify({ ...stored, amount: 0 }),
		[claimKey("cents")]: JSON.stringify({ ...stored, amount: 1.5 }),
		[paymentKey("t1")]: JSON.stringify({ claimIds: [] }),
		[paymentKey("t2")]: JSON.stringify({ claimIds: ["dinner"] }),
		[aliasKey("bank")]: JSON.stringify({ payeeId: "jan" }),
		"abt-insurance:policy:x": "{}",
	});
	assert.deepEqual(data.claims, [dinner]);
	assert.deepEqual(data.payments, { t1: [], t2: ["dinner"] });
	assert.deepEqual(data.aliases, { bank: "jan" });
});
