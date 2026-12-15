import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { SourceTextModule } from "node:vm";

async function load(file) {
	const source = await readFile(
		new URL(`../src/features/workflows/insurance/lib/${file}`, import.meta.url),
		"utf8",
	);
	const module = new SourceTextModule(stripTypeScriptTypes(source));
	await module.link(() => {
		throw new Error(`${file} should have no imports`);
	});
	await module.evaluate();
	return module.namespace;
}

const { planImport, readInsurance, recordKey, toFile } = await load("records.ts");
const { nextPayment, perYear, total } = await load("premiums.ts");
const { coversFromLines, coversToLines, parts, phoneLink } = await load("text.ts");

const plain = (value) => JSON.parse(JSON.stringify(value));
const file = (data) => JSON.stringify({ type: "abt-insurance", version: 1, ...data });
const ids = () => {
	let next = 0;
	return { newId: () => `new${++next}`, now: 100 };
};
const EMPTY = { policies: [], contacts: [], todos: [] };

test("a premium adds up to a year", () => {
	assert.equal(perYear({ premium: 10, frequency: "monthly" }), 120);
	assert.equal(perYear({ premium: 10, frequency: "quarterly" }), 40);
	assert.equal(perYear({ premium: 10, frequency: "halfyearly" }), 20);
	const sum = total([
		{ premium: 100, frequency: "yearly", approximate: true },
		{ premium: 5, frequency: "monthly", approximate: false },
	]);
	assert.deepEqual(plain(sum), { amount: 160, approximate: true });
});

test("the next payment is worked out from any payment date", () => {
	const next = (paymentDate, frequency, today) => nextPayment({ paymentDate, frequency }, today);
	assert.equal(next("2026-12-04", "yearly", "2026-12-15"), "2027-12-04");
	assert.equal(next("2026-12-15", "yearly", "2026-12-15"), "2026-12-15");
	assert.equal(next("2020-08-05", "yearly", "2026-12-15"), "2027-08-05");
	assert.equal(next("2027-03-01", "monthly", "2026-12-15"), "2027-03-01");
	assert.equal(next("2026-11-30", "quarterly", "2026-12-15"), "2027-02-28");
	assert.equal(next("2026-01-31", "monthly", "2027-02-10"), "2027-02-28");
	assert.equal(next("", "yearly", "2026-12-15"), null);
});

test("records are read in the order they were added, without emptied or broken ones", () => {
	const data = readInsurance({
		[recordKey("policy", "b")]: JSON.stringify({ name: "Car", createdAt: 2, kind: "spaceship" }),
		[recordKey("policy", "a")]: JSON.stringify({ name: "Home", createdAt: 1, premium: -5 }),
		[recordKey("policy", "gone")]: null,
		[recordKey("policy", "nameless")]: "{}",
		[recordKey("todo", "broken")]: "{",
		"abt-insurance:constructor:x": "{}",
		"abt-portfolio:owner:x": JSON.stringify({ name: "Someone" }),
	});
	assert.deepEqual(plain(data.policies.map(({ name, kind, premium }) => [name, kind, premium])), [
		["Home", "other", 0],
		["Car", "other", 0],
	]);
	assert.equal(data.todos.length, 0);
});

test("importing an export changes nothing", () => {
	const first = planImport(
		file({ policies: [{ id: "home", name: "Home" }], contacts: [{ label: "Help", value: "112" }] }),
		EMPTY,
		ids(),
	);
	assert.equal(first.added, 2);
	const again = planImport(toFile(first), first, ids());
	assert.deepEqual([again.added, again.changed, again.unchanged], [0, 0, 2]);
});

test("an import keeps what the file leaves out, and refuses other files", () => {
	const [home] = planImport(
		file({ policies: [{ id: "home", name: "Home" }] }),
		EMPTY,
		ids(),
	).policies;
	const current = { ...EMPTY, policies: [{ ...home, managerIds: ["me"], categoryId: "cat" }] };
	const plan = planImport(
		file({ policies: [{ id: "home", name: "House" }, { id: "x" }] }),
		current,
		ids(),
	);
	assert.deepEqual([plan.added, plan.changed, plan.skipped], [0, 1, 1]);
	assert.equal(plan.policies[0].name, "House");
	assert.equal(plan.policies[0].categoryId, "cat");
	assert.deepEqual(plain(plan.policies[0].managerIds), ["me"]);
	assert.equal(planImport("{}", EMPTY, ids()), null);
	assert.equal(planImport("nope", EMPTY, ids()), null);
	assert.equal(
		planImport(file({ todos: [{ id: "a:b", text: "x" }] }), EMPTY, ids()).todos[0].id,
		"new1",
	);
});

test("text finds bold words and web links only", () => {
	assert.deepEqual(plain(parts("a **b** [c](https://d.be/e) f")), [
		{ text: "a " },
		{ text: "b", bold: true },
		{ text: " " },
		{ text: "c", href: "https://d.be/e" },
		{ text: " f" },
	]);
	assert.deepEqual(plain(parts("[x](javascript:alert(1))")), [
		{ text: "[x](javascript:alert(1))" },
	]);
	assert.deepEqual(plain(parts("See https://d.be.")), [
		{ text: "See " },
		{ text: "https://d.be", href: "https://d.be" },
		{ text: "." },
	]);
	assert.equal(phoneLink("03 123 45 67"), "tel:031234567");
	assert.equal(phoneLink("Online"), null);
});

test("covers survive being edited as lines", () => {
	const covers = [
		{ title: "Theft", text: "Belongings: all of them" },
		{ title: "Glass", text: "" },
	];
	assert.deepEqual(plain(coversFromLines(coversToLines(covers))), covers);
});
