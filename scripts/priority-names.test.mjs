import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { SourceTextModule } from "node:vm";

const folder = new URL("../src/lib/actual/templates/", import.meta.url);
const load = async (name) => {
	const url = new URL(`${name}.ts`, folder);
	return new SourceTextModule(stripTypeScriptTypes(await readFile(url, "utf8")), {
		identifier: url.href,
	});
};
const names = await load("priority-names");
await names.link((specifier) => load(specifier.replace("./", "")));
await names.evaluate();
const { knownPriorities, namedPriority, namedPriorityInText, parsePriorityNames, shortPriority } =
	names.namespace;

const plain = (value) => JSON.parse(JSON.stringify(value));

test("a name shows with its number, and a priority without one as before", () => {
	const named = { 1: "Health" };
	assert.equal(namedPriority(named, 1), "Health (priority 1)");
	assert.equal(namedPriority(named, 2), "Priority 2");
	assert.equal(namedPriority(named, null), "Remainder");
	assert.equal(namedPriorityInText(named, 1), "Health (priority 1)");
	assert.equal(namedPriorityInText(named, 2), "priority 2");
	assert.equal(shortPriority(named, 1), "Health");
	assert.equal(shortPriority(named, 0), "0");
});

test("unusable entries in synced data are dropped", () => {
	const raw = { 0: " Bills ", 1: "", 2: 5, "-1": "x", 1.5: "x", "03": "x", 1000: "x", a: "x" };
	assert.deepEqual(plain(parsePriorityNames(JSON.stringify(raw))), { 0: "Bills" });
	for (const broken of [null, "", "{", "[]", '"Health"', "null"]) {
		assert.deepEqual(plain(parsePriorityNames(broken)), {});
	}
	assert.equal(parsePriorityNames(JSON.stringify({ 1: "x".repeat(90) }))[1].length, 40);
});

test("named and used priorities are listed once, by number", () => {
	assert.deepEqual(plain(knownPriorities({ 10: "Fun", 2: "Home" }, [2, 1])), [1, 2, 10]);
	assert.deepEqual(plain(knownPriorities({})), []);
});
