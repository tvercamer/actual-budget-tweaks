/** Reads the cell values of an .xlsx file: a zip of XML parts. Formulas give their last saved result. */

export type Cell = string | number | boolean | null;

export interface Sheet {
	name: string;
	rows: Cell[][];
}

export interface Workbook {
	sheets: Sheet[];
	/** Dates count from 1904 instead of 1900, as old Excel for Mac saved them. */
	date1904: boolean;
}

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;

/** The zip's files by path, unpacked when asked for. */
function openZip(buffer: ArrayBuffer): (path: string) => Promise<string | null> {
	const view = new DataView(buffer);
	let end = buffer.byteLength - 22;
	while (end >= 0 && view.getUint32(end, true) !== END_OF_DIRECTORY) {
		end--;
	}
	if (end < 0) {
		throw new Error("Not a zip file");
	}
	const entries = new Map<string, { method: number; size: number; offset: number }>();
	let at = view.getUint32(end + 16, true);
	for (let i = view.getUint16(end + 10, true); i > 0; i--) {
		if (view.getUint32(at, true) !== DIRECTORY_ENTRY) {
			throw new Error("Damaged zip file");
		}
		const nameLength = view.getUint16(at + 28, true);
		const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
		entries.set(name, {
			method: view.getUint16(at + 10, true),
			size: view.getUint32(at + 20, true),
			offset: view.getUint32(at + 42, true),
		});
		at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
	}
	return async (path) => {
		const entry = entries.get(path);
		if (!entry) {
			return null;
		}
		const { offset, size, method } = entry;
		const start =
			offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
		const body = new Response(new Uint8Array(buffer, start, size)).body!;
		return new Response(
			method === 0 ? body : body.pipeThrough(new DecompressionStream("deflate-raw")),
		).text();
	};
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const decode = (text: string): string =>
	text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, name: string) => {
		if (name[0] !== "#") {
			return ENTITIES[name] ?? whole;
		}
		const hex = name[1].toLowerCase() === "x";
		return String.fromCodePoint(parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10));
	});

/** The elements called `tag`, whatever namespace prefix the writer gave them. */
function elements(xml: string, tag: string): { attrs: Record<string, string>; inner: string }[] {
	const pattern = new RegExp(
		`<(?:\\w+:)?${tag}((?:\\s[^>]*?)?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${tag}>)`,
		"g",
	);
	return [...xml.matchAll(pattern)].map(([, attrs, inner = ""]) => ({
		attrs: Object.fromEntries(
			[...attrs.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, key, a, b]) => [
				key,
				decode(a ?? b),
			]),
		),
		inner,
	}));
}

/** The text of a string item, without the reading hints East Asian text can carry. */
const textOf = (xml: string): string =>
	elements(xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ""), "t")
		.map((t) => decode(t.inner))
		.join("");

/** 0 for "A1", 27 for "AB3". */
const columnOf = (ref: string): number =>
	[...ref.replace(/\d+$/, "")].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1;

function readCell(attrs: Record<string, string>, inner: string, shared: string[]): Cell {
	if (attrs.t === "inlineStr") {
		return textOf(inner);
	}
	const value = elements(inner, "v")[0]?.inner;
	if (value === undefined || value === "" || attrs.t === "e") {
		return null;
	}
	switch (attrs.t) {
		case "s":
			return shared[Number(value)] ?? null;
		case "b":
			return value === "1";
		case "str":
		case "d":
			return decode(value);
		default:
			return Number.isFinite(Number(value)) ? Number(value) : null;
	}
}

function readSheet(xml: string, shared: string[]): Cell[][] {
	const rows: Cell[][] = [];
	for (const row of elements(xml, "row")) {
		const cells: Cell[] = [];
		for (const { attrs, inner } of elements(row.inner, "c")) {
			const column = attrs.r ? columnOf(attrs.r) : cells.length;
			while (cells.length < column) {
				cells.push(null);
			}
			cells[column] = readCell(attrs, inner, shared);
		}
		rows.push(cells);
	}
	return rows;
}

/** Throws when the file isn't a workbook. Hidden sheets are left out. */
export async function readWorkbook(buffer: ArrayBuffer): Promise<Workbook> {
	const read = openZip(buffer);
	const workbook = await read("xl/workbook.xml");
	const rels = await read("xl/_rels/workbook.xml.rels");
	if (!workbook || !rels) {
		throw new Error("Not an Excel workbook");
	}
	const targets = new Map(
		elements(rels, "Relationship").map(({ attrs }) => [attrs.Id, attrs.Target]),
	);
	const shared = elements((await read("xl/sharedStrings.xml")) ?? "", "si").map((item) =>
		textOf(item.inner),
	);
	const sheets: Sheet[] = [];
	for (const { attrs } of elements(workbook, "sheet")) {
		const id = Object.keys(attrs).find((key) => key.endsWith(":id"));
		const target = id && targets.get(attrs[id]);
		if (!target?.includes("worksheets/") || (attrs.state ?? "visible") !== "visible") {
			continue;
		}
		const xml = await read(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
		if (xml) {
			sheets.push({ name: attrs.name, rows: readSheet(xml, shared) });
		}
	}
	const date1904 = elements(workbook, "workbookPr")[0]?.attrs.date1904;
	return { sheets, date1904: date1904 === "1" || date1904 === "true" };
}
