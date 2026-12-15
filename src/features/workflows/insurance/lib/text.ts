import type { Cover } from "./types";

export interface Part {
	text: string;
	bold?: boolean;
	href?: string;
}

const MARKUP =
	/\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+[^\s).,;:!?])/g;

/** Splits text at its **bold** words, [links](https://…) and bare addresses. */
export function parts(text: string): Part[] {
	const out: Part[] = [];
	let from = 0;
	for (const match of text.matchAll(MARKUP)) {
		if (match.index > from) {
			out.push({ text: text.slice(from, match.index) });
		}
		const [whole, bold, label, href, bare] = match;
		out.push(bold ? { text: bold, bold: true } : { text: label ?? bare, href: href ?? bare });
		from = match.index + whole.length;
	}
	if (from < text.length) {
		out.push({ text: text.slice(from) });
	}
	return out;
}

/** A tel: address for text that is nothing but a phone number. */
export const phoneLink = (text: string): string | null =>
	/^\+?[\d\s./()-]{3,}$/.test(text.trim()) ? `tel:${text.replace(/[^\d+]/g, "")}` : null;

export const toLines = (items: string[]): string => items.join("\n");
export const fromLines = (text: string): string[] =>
	text
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

export const coversToLines = (covers: Cover[]): string =>
	toLines(covers.map(({ title, text }) => (title && text ? `${title}: ${text}` : title || text)));

/** One cover per line; what comes before the first colon is its title. */
export const coversFromLines = (text: string): Cover[] =>
	fromLines(text).map((line) => {
		const at = line.indexOf(": ");
		return at > 0
			? { title: line.slice(0, at).trim(), text: line.slice(at + 2).trim() }
			: { title: line.replace(/:$/, ""), text: "" };
	});
