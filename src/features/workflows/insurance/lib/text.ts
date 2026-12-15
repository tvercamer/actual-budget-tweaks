import type { Contact, Cover } from "./types";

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

/** Text without its markup. */
export const plainText = (text: string): string =>
	parts(text)
		.map((part) => part.text)
		.join("");

/** A tel: address for text that is nothing but a phone number. */
export const phoneLink = (text: string): string | null =>
	/^\+?[\d\s./()-]{3,}$/.test(text.trim())
		? // The (0) in +32 (0)3 is only dialled from inside the country.
			`tel:${text.replace(/^(\s*\+.*?)\(0\)/, "$1").replace(/[^\d+]/g, "")}`
		: null;

export interface ContactLink {
	type: "phone" | "email" | "website";
	href: string;
}

/**
 * What choosing a contact opens: its phone number, email address or website, else the first link in
 * its note. Null when there's nothing to open.
 */
export function contactLink({ value, note }: Pick<Contact, "value" | "note">): ContactLink | null {
	const text = value.trim();
	const phone = phoneLink(text);
	if (phone) {
		return { type: "phone", href: phone };
	}
	if (/^[^\s@:/?&]+@[^\s@:/?&]+\.[^\s@:/?&]+$/.test(text)) {
		return { type: "email", href: `mailto:${text}` };
	}
	const href =
		parts(text).find((part) => part.href)?.href ??
		// An address typed without its https://.
		(/^([a-z\d-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(text)
			? `https://${text}`
			: parts(note).find((part) => part.href)?.href);
	return href ? { type: "website", href } : null;
}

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
