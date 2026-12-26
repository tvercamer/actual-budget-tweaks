/** Each account's details are their own row in Actual's synced preferences, like Insurance's. */
export const PREFIX = "abt-account:";

export const detailsKey = (accountId: string) => PREFIX + accountId;

export interface Card {
	/** Whose or which card it is. */
	name: string;
	number: string;
	expires: string;
}

/** Anything else worth keeping, under a name of its own. */
export interface Extra {
	label: string;
	value: string;
}

export interface AccountDetails {
	bank: string;
	holder: string;
	/** An IBAN, or a number as the bank writes it. */
	number: string;
	bic: string;
	cards: Card[];
	extras: Extra[];
}

export const emptyDetails = (): AccountDetails => ({
	bank: "",
	holder: "",
	number: "",
	bic: "",
	cards: [],
	extras: [],
});

type Raw = Record<string, unknown>;

const isRaw = (value: unknown): value is Raw =>
	!!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const rows = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter(isRaw) : []);

const compact = (value: string) => value.replace(/[\s-]/g, "");
const inFours = (value: string) => value.replace(/(.{4})(?=.)/g, "$1 ");

const looksLikeIban = (value: string) => /^[A-Z]{2}\d{2}[A-Z\d]{11,30}$/i.test(compact(value));
const looksLikeCard = (value: string) => /^\d{12,19}$/.test(compact(value));

/** An IBAN in groups of four; any other number stays as it was typed. */
export const formatAccountNumber = (value: string): string =>
	looksLikeIban(value) ? inFours(compact(value).toUpperCase()) : value.trim();

/** A full card number in the groups printed on the card; anything else stays as it was typed. */
export function formatCardNumber(value: string): string {
	if (!looksLikeCard(value)) {
		return value.trim();
	}
	const digits = compact(value);
	// American Express prints 4-6-5.
	return /^3[47]\d{13}$/.test(digits)
		? `${digits.slice(0, 4)} ${digits.slice(4, 10)} ${digits.slice(10)}`
		: inFours(digits);
}

/** A card number with only its last four digits showing; null when it holds no more than those. */
export function maskCardNumber(value: string): string | null {
	const digits = value.replace(/\D/g, "");
	return digits.length > 4 ? `•••• ${digits.slice(-4)}` : null;
}

/** What to put on the clipboard: IBANs and card numbers without spaces, as forms want them. */
export const toCopy = (value: string): string =>
	looksLikeIban(value) || looksLikeCard(value) ? compact(value) : value;

/** Whether it's written like an IBAN but its check digits are wrong, so there's a typo in it. */
export function hasIbanTypo(value: string): boolean {
	if (!looksLikeIban(value)) {
		return false;
	}
	const iban = compact(value).toUpperCase();
	let remainder = 0;
	for (const char of iban.slice(4) + iban.slice(0, 4)) {
		for (const digit of String(parseInt(char, 36))) {
			remainder = (remainder * 10 + Number(digit)) % 97;
		}
	}
	return remainder !== 1;
}

/** Checks every field, as synced data can come from another version, and drops empty rows. */
export function cleanDetails(raw: unknown): AccountDetails {
	if (!isRaw(raw)) {
		return emptyDetails();
	}
	return {
		bank: text(raw.bank),
		holder: text(raw.holder),
		number: formatAccountNumber(text(raw.number)),
		bic: text(raw.bic).toUpperCase(),
		cards: rows(raw.cards)
			.map((card) => ({
				name: text(card.name),
				number: formatCardNumber(text(card.number)),
				expires: text(card.expires),
			}))
			.filter((card) => card.name || card.number || card.expires),
		extras: rows(raw.extras)
			.map((extra) => ({ label: text(extra.label), value: text(extra.value) }))
			.filter((extra) => extra.label || extra.value),
	};
}

export const isEmpty = (details: AccountDetails): boolean =>
	Object.values(details).every((value) => !value.length);

export function parseDetails(value: string | null | undefined): AccountDetails {
	try {
		return cleanDetails(JSON.parse(value ?? "null"));
	} catch {
		return emptyDetails();
	}
}

/** The banks and holders used on any account, to choose from. */
export function knownNames(prefs: Record<string, string | null | undefined>): {
	banks: string[];
	holders: string[];
} {
	const all = Object.entries(prefs)
		.filter(([key]) => key.startsWith(PREFIX))
		.map(([, value]) => parseDetails(value));
	const names = (key: "bank" | "holder") =>
		[...new Set(all.map((details) => details[key]).filter(Boolean))].sort((a, b) =>
			a.localeCompare(b),
		);
	return { banks: names("bank"), holders: names("holder") };
}
