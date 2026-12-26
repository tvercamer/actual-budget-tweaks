import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";

const source = await readFile(
	new URL("../src/features/readability/tags-column/note-tags.ts", import.meta.url),
	"utf8",
);
const { addTags, typedTags } = await import(
	`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(source))}`
);

test("tags are read with or without a #, several at once", () => {
	assert.deepEqual(typedTags("food"), ["food"]);
	assert.deepEqual(typedTags(" #food trip#food "), ["food", "trip"]);
	assert.deepEqual(typedTags(" # "), []);
});

test("tags go at the end of the note, once", () => {
	assert.equal(addTags("", ["food"]), "#food");
	assert.equal(addTags("Dinner ", ["food", "trip"]), "Dinner #food #trip");
	assert.equal(addTags("Dinner #food", ["food"]), "Dinner #food");
	assert.equal(addTags("Dinner #foodie", ["food"]), "Dinner #foodie #food");
	// Actual reads ## as an escaped #, not as a tag.
	assert.equal(addTags("Dinner ##food", ["food"]), "Dinner ##food #food");
});
