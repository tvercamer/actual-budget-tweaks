import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";

const source = await readFile(
	new URL("../src/features/workflows/account-details/details.ts", import.meta.url),
	"utf8",
);
const {
	cleanDetails,
	emptyDetails,
	formatAccountNumber,
	formatCardNumber,
	hasIbanTypo,
	isEmpty,
	knownNames,
	maskCardNumber,
	parseDetails,
	toCopy,
} = await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(source))}`);

test("an IBAN is grouped, other account numbers stay as typed", () => {
	assert.equal(formatAccountNumber("be68539007547034"), "BE68 5390 0754 7034");
	assert.equal(formatAccountNumber(" BE68-5390-0754-7034 "), "BE68 5390 0754 7034");
	assert.equal(formatAccountNumber("123-4567890-12"), "123-4567890-12");
});

test("a typo in an IBAN is noticed, other numbers aren't judged", () => {
	assert.equal(hasIbanTypo("BE68 5390 0754 7034"), false);
	assert.equal(hasIbanTypo("NL91ABNA0417164300"), false);
	assert.equal(hasIbanTypo("BE68 5390 0754 7043"), true);
	assert.equal(hasIbanTypo("123-4567890-12"), false);
	assert.equal(hasIbanTypo(""), false);
});

test("card numbers are grouped as printed and masked to their last four digits", () => {
	assert.equal(formatCardNumber("4111111111111111"), "4111 1111 1111 1111");
	assert.equal(formatCardNumber("378282246310005"), "3782 822463 10005");
	assert.equal(formatCardNumber("ends in 1234"), "ends in 1234");
	assert.equal(maskCardNumber("4111 1111 1111 1234"), "•••• 1234");
	// Nothing to hide when only the last digits were kept.
	assert.equal(maskCardNumber("•••• 1234"), null);
});

test("numbers are copied without spaces, text as it is", () => {
	assert.equal(toCopy("BE68 5390 0754 7034"), "BE68539007547034");
	assert.equal(toCopy("4111 1111 1111 1111"), "4111111111111111");
	assert.equal(toCopy("KBC Brussels"), "KBC Brussels");
});

test("malformed details are dropped, field by field", () => {
	assert.deepEqual(parseDetails(null), emptyDetails());
	assert.deepEqual(parseDetails("{not json"), emptyDetails());
	assert.deepEqual(parseDetails('"text"'), emptyDetails());
	assert.deepEqual(
		cleanDetails({
			bank: " KBC ",
			holder: 5,
			bic: "kredbebb",
			cards: [null, { name: "", number: " " }, { name: "Visa", number: 4 }],
			extras: { label: "x" },
		}),
		{
			...emptyDetails(),
			bank: "KBC",
			bic: "KREDBEBB",
			cards: [{ name: "Visa", number: "", expires: "" }],
		},
	);
	assert.ok(isEmpty(cleanDetails({ cards: [{ name: " " }], extras: [{}] })));
	assert.ok(!isEmpty(cleanDetails({ extras: [{ value: "x" }] })));
});

test("banks and holders of other accounts can be chosen again", () => {
	assert.deepEqual(
		knownNames({
			"abt-account:1": '{"bank":"KBC","holder":"Sam"}',
			"abt-account:2": '{"bank":"Argenta","holder":"Sam"}',
			"abt-account:3": null,
			"abt-insurance:policy:1": '{"bank":"Other"}',
		}),
		{ banks: ["Argenta", "KBC"], holders: ["Sam"] },
	);
});
