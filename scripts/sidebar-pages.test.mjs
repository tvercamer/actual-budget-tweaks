import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { SourceTextModule } from "node:vm";

const source = await readFile(
	new URL("../src/features/workflows/sidebar-pages/order.ts", import.meta.url),
	"utf8",
);
const module = new SourceTextModule(stripTypeScriptTypes(source));
await module.link(() => {
	throw new Error("order.ts should have no runtime imports");
});
await module.evaluate();
const { applyMove, mergeOrder, parseOrder } = module.namespace;

const list = (ids) => ids.split(" ").filter(Boolean);
const merge = (actual, ours, saved) => mergeOrder(list(actual), list(ours), list(saved)).join(" ");
const move = (all, shown) => applyMove(list(all), list(shown)).join(" ");

test("without a saved order ours follow Actual's", () => {
	assert.equal(
		merge("budget reports", "calendar portfolio", ""),
		"budget reports calendar portfolio",
	);
});

test("a saved order comes back as it was", () => {
	const saved = "portfolio budget calendar reports";
	assert.equal(merge("budget reports", "calendar portfolio", saved), saved);
});

test("after a change in Actual's settings ours stay behind the same page", () => {
	const saved = "portfolio budget calendar reports";
	assert.equal(
		merge("reports budget", "calendar portfolio", saved),
		"portfolio reports budget calendar",
	);
});

test("new pages get a place and unknown ones are left out", () => {
	assert.equal(
		merge("budget new reports", "calendar portfolio", "budget portfolio gone reports"),
		"budget portfolio new reports calendar",
	);
});

test("a move leaves the pages that aren't shown where they are", () => {
	const all = "budget reports payees calendar graph portfolio";
	assert.equal(
		move(all, "portfolio budget reports calendar"),
		"portfolio budget reports payees calendar graph",
	);
	assert.equal(
		move(all, "budget calendar portfolio reports"),
		"budget payees calendar graph portfolio reports",
	);
	assert.equal(move(all, "budget reports calendar portfolio"), all);
});

test("an unusable saved order counts as none", () => {
	for (const raw of [null, "", "{", "3", '{"a":1}']) {
		assert.deepEqual([...parseOrder(raw)], []);
	}
	assert.deepEqual([...parseOrder('["budget",4,"budget","graph"]')], ["budget", "graph"]);
});
