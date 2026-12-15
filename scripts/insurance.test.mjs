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

const { orderKey, planImport, readInsurance, recordKey, toFile } = await load("records.ts");
const { nextPayment, perYear, total } = await load("premiums.ts");
const { isDue, toRemind } = await load("reminders.ts");
const { contactLink, coversFromLines, coversToLines, parts, phoneLink } = await load("text.ts");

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

test("items to check keep the order they were put in, with new ones last", () => {
	const todo = (text, createdAt) => JSON.stringify({ text, createdAt });
	const { todos } = readInsurance({
		[recordKey("todo", "a")]: todo("First", 1),
		[recordKey("todo", "b")]: todo("Second", 2),
		[recordKey("todo", "c")]: todo("New", 3),
		[orderKey("todo")]: JSON.stringify(["b", "gone", "a"]),
	});
	assert.deepEqual(plain(todos.map(({ id }) => id)), ["b", "a", "c"]);
	// Saved before items had these.
	assert.deepEqual([todos[0].policyId, todos[0].due], [null, ""]);
});

test("insurances keep the order they were put in", () => {
	const { policies } = readInsurance({
		[recordKey("policy", "a")]: JSON.stringify({ name: "Home", createdAt: 1 }),
		[recordKey("policy", "b")]: JSON.stringify({ name: "Car", createdAt: 2 }),
		[orderKey("policy")]: JSON.stringify(["b", "a"]),
		[orderKey("todo")]: JSON.stringify(["a", "b"]),
	});
	assert.deepEqual(plain(policies.map(({ id }) => id)), ["b", "a"]);
});

test("an item is due from its day until it's done, and reminded of once a day", () => {
	const item = { id: "a", done: false, due: "2029-01-01" };
	assert.equal(isDue(item, "2028-12-31"), false);
	assert.equal(isDue(item, "2029-01-01"), true);
	assert.equal(isDue({ ...item, done: true }, "2029-02-01"), false);
	assert.equal(isDue({ ...item, due: "" }, "2029-02-01"), false);
	const ids = (todos, last) => plain(toRemind(todos, "2029-01-02", last).map(({ id }) => id));
	assert.deepEqual(ids([item], { date: "", ids: [] }), ["a"]);
	assert.deepEqual(ids([item], { date: "2029-01-01", ids: ["a"] }), ["a"]);
	assert.deepEqual(ids([item], { date: "2029-01-02", ids: ["a"] }), []);
	assert.deepEqual(ids([item, { ...item, id: "b" }], { date: "2029-01-02", ids: ["a"] }), [
		"a",
		"b",
	]);
});

test("a contact opens its number, address or website", () => {
	const link = (value, note = "") => plain(contactLink({ value, note }));
	assert.deepEqual(link("011 34 44 22"), { type: "phone", href: "tel:011344422" });
	assert.deepEqual(link("+32 (0)11 34 44 22"), { type: "phone", href: "tel:+3211344422" });
	assert.deepEqual(link("help@insurer.be"), { type: "email", href: "mailto:help@insurer.be" });
	assert.deepEqual(link("www.insurer.be/claims"), {
		type: "website",
		href: "https://www.insurer.be/claims",
	});
	assert.deepEqual(link("[Claims](https://d.be/e)"), { type: "website", href: "https://d.be/e" });
	assert.deepEqual(link("Online", "See [claims](https://d.be/e)"), {
		type: "website",
		href: "https://d.be/e",
	});
	assert.equal(link("Ask at the office"), null);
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
