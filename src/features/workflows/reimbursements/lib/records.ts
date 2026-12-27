/** Each record is its own row in Actual's synced preferences, like Insurance's. */
export const PREFIX = "abt-reimbursement:";

/** Money one person owes for one expense. A dinner with three friends is three of these. */
export interface Claim {
	id: string;
	/** Who owes it, as a payee in Actual. */
	payeeId: string;
	/** That payee's name when it was saved, for once it's merged or deleted. */
	name: string;
	/** In minor units, like Actual's amounts, and above zero. */
	amount: number;
	/** What it was for. */
	description: string;
	/** When it was paid, YYYY-MM-DD. Only payments from then on count. */
	date: string;
	/** The expense in the budget, if it's there. */
	transactionId: string | null;
	/** The day the rest was marked as settled by hand, YYYY-MM-DD; or empty. */
	settled: string;
	createdAt: number;
}

export interface ReimbursementData {
	claims: Claim[];
	/** What the user said about a payment: the claims it pays back, or none when it isn't one. */
	payments: Record<string, string[]>;
	/** Payees whose payments count as another's, by the id of the payee that pays. */
	aliases: Record<string, string>;
}

export const claimKey = (id: string) => `${PREFIX}claim:${id}`;
export const paymentKey = (transactionId: string) => `${PREFIX}payment:${transactionId}`;
export const aliasKey = (payeeId: string) => `${PREFIX}payee:${payeeId}`;

type Raw = Record<string, unknown>;

const isRaw = (value: unknown): value is Raw =>
	!!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const date = (value: unknown): string =>
	/^\d{4}-\d{2}-\d{2}$/.test(text(value)) ? text(value) : "";

// Synced data can come from another version, so every field is checked. Null drops the record.
function toClaim(id: string, raw: Raw): Claim | null {
	const amount = Number.isSafeInteger(raw.amount) ? (raw.amount as number) : 0;
	if (amount <= 0 || !text(raw.payeeId) || !date(raw.date)) {
		return null;
	}
	return {
		id,
		payeeId: text(raw.payeeId),
		name: text(raw.name),
		amount,
		description: text(raw.description),
		date: date(raw.date),
		transactionId: text(raw.transactionId) || null,
		settled: date(raw.settled),
		createdAt: Number.isFinite(raw.createdAt) ? (raw.createdAt as number) : 0,
	};
}

function parseJson(value: string): unknown {
	try {
		return JSON.parse(value);
	} catch {
		return null;
	}
}

/** Reads the reimbursements out of a budget's preferences, skipping emptied and malformed rows. */
export function readReimbursements(
	prefs: Record<string, string | null | undefined>,
): ReimbursementData {
	const data: ReimbursementData = { claims: [], payments: {}, aliases: {} };
	for (const [key, value] of Object.entries(prefs)) {
		if (!key.startsWith(PREFIX) || value == null) {
			continue;
		}
		const raw = parseJson(value);
		const at = key.indexOf(":", PREFIX.length);
		const kind = key.slice(PREFIX.length, at);
		const id = key.slice(at + 1);
		if (at < 0 || !id || !isRaw(raw)) {
			continue;
		}
		if (kind === "claim") {
			const claim = toClaim(id, raw);
			if (claim) {
				data.claims.push(claim);
			}
		} else if (kind === "payment" && Array.isArray(raw.claimIds)) {
			data.payments[id] = raw.claimIds.map(text).filter(Boolean);
		} else if (kind === "payee" && text(raw.payeeId)) {
			data.aliases[id] = text(raw.payeeId);
		}
	}
	data.claims.sort(
		(a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
	);
	return data;
}
