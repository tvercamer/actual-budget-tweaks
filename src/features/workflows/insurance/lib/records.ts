import type { Contact, Cover, Frequency, InsuranceData, Policy, PolicyKind, Todo } from "./types";

/** Each record is its own row in Actual's synced preferences, like Portfolio's. */
export const PREFIX = "abt-insurance:";

export interface Records {
	policy: Policy;
	contact: Contact;
	todo: Todo;
}
export type Kind = keyof Records;

export const recordKey = (kind: Kind, id: string) => `${PREFIX}${kind}:${id}`;

/** Kinds put in an order by hand, kept as a list of ids. */
export type Ordered = "policy" | "todo";

export const orderKey = (kind: Ordered) => `${PREFIX}order:${kind}`;

type Raw = Record<string, unknown>;
const KINDS: PolicyKind[] = [
	"home",
	"car",
	"life",
	"health",
	"liability",
	"travel",
	"bank",
	"legal",
	"other",
];
const FREQUENCIES: Frequency[] = ["yearly", "halfyearly", "quarterly", "monthly"];

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const amount = (value: unknown): number =>
	typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
const date = (value: unknown): string =>
	/^\d{4}-\d{2}-\d{2}$/.test(text(value)) ? text(value) : "";
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const texts = (value: unknown): string[] => list(value).map(text).filter(Boolean);
const isRaw = (value: unknown): value is Raw =>
	!!value && typeof value === "object" && !Array.isArray(value);

// Synced data can come from another version of ABT, and imports from anywhere, so every field is
// checked. Null drops a record.
const parsers: { [K in Kind]: (id: string, raw: Raw) => Records[K] | null } = {
	policy: (id, raw) =>
		text(raw.name)
			? {
					id,
					name: text(raw.name),
					kind: KINDS.find((kind) => kind === raw.kind) ?? "other",
					insurer: text(raw.insurer),
					number: text(raw.number),
					details: text(raw.details),
					managerIds: texts(raw.managerIds),
					categoryId: text(raw.categoryId) || null,
					premium: amount(raw.premium),
					approximate: raw.approximate === true,
					frequency: FREQUENCIES.find((frequency) => frequency === raw.frequency) ?? "yearly",
					paymentDate: date(raw.paymentDate),
					notice: text(raw.notice),
					covered: list(raw.covered).flatMap((item): Cover[] => {
						const cover = isRaw(item) ? { title: text(item.title), text: text(item.text) } : null;
						return cover && (cover.title || cover.text) ? [cover] : [];
					}),
					examples: texts(raw.examples),
					excluded: texts(raw.excluded),
					tips: texts(raw.tips),
					claimSteps: texts(raw.claimSteps),
					createdAt: amount(raw.createdAt),
				}
			: null,
	contact: (id, raw) =>
		text(raw.label) || text(raw.value)
			? {
					id,
					label: text(raw.label),
					value: text(raw.value),
					note: text(raw.note),
					createdAt: amount(raw.createdAt),
				}
			: null,
	todo: (id, raw) =>
		text(raw.text)
			? {
					id,
					text: text(raw.text),
					done: raw.done === true,
					policyId: text(raw.policyId) || null,
					due: date(raw.due),
					createdAt: amount(raw.createdAt),
				}
			: null,
};

function parseJson(value: string): unknown {
	try {
		return JSON.parse(value);
	} catch {
		return null;
	}
}

/** Reads the insurances out of a budget's preferences, skipping emptied and malformed rows. */
export function readInsurance(prefs: Record<string, string | null | undefined>): InsuranceData {
	const found: { [K in Kind]: Records[K][] } = { policy: [], contact: [], todo: [] };
	const add = <K extends Kind>(kind: K, id: string, raw: Raw) => {
		const record = parsers[kind](id, raw);
		if (record) {
			found[kind].push(record);
		}
	};
	for (const [key, value] of Object.entries(prefs)) {
		if (!key.startsWith(PREFIX) || value == null) {
			continue;
		}
		const raw = parseJson(value);
		const [kind, id] = key.slice(PREFIX.length).split(":");
		if (id && Object.hasOwn(parsers, kind) && isRaw(raw)) {
			add(kind as Kind, id, raw);
		}
	}
	const added = (a: { id: string; createdAt: number }, b: { id: string; createdAt: number }) =>
		a.createdAt - b.createdAt || a.id.localeCompare(b.id);
	const arrange = <K extends Ordered>(kind: K): Records[K][] => {
		const order = texts(parseJson(prefs[orderKey(kind)] ?? ""));
		// One that was never moved comes after the ones that were.
		const place = ({ id }: Records[K]) => (order.includes(id) ? order.indexOf(id) : order.length);
		return found[kind].sort((a, b) => place(a) - place(b) || added(a, b));
	};
	return {
		policies: arrange("policy"),
		contacts: found.contact.sort(added),
		todos: arrange("todo"),
	};
}

const FILE_TYPE = "abt-insurance";

export const toFile = (data: InsuranceData): string =>
	JSON.stringify({ type: FILE_TYPE, version: 1, ...data }, null, 2);

export interface ImportPlan extends InsuranceData {
	added: number;
	changed: number;
	unchanged: number;
	/** Entries without the name or text they need. */
	skipped: number;
}

/**
 * What importing a file would save; null when it isn't an insurance file. A field the file leaves
 * out keeps its current value, so importing again doesn't undo a manager or category set since.
 */
export function planImport(
	content: string,
	current: InsuranceData,
	{ newId, now }: { newId: () => string; now: number },
): ImportPlan | null {
	const file = parseJson(content);
	if (!isRaw(file) || file.type !== FILE_TYPE) {
		return null;
	}
	const plan: ImportPlan = {
		policies: [],
		contacts: [],
		todos: [],
		added: 0,
		changed: 0,
		unchanged: 0,
		skipped: 0,
	};
	let order = now;
	const collect = <K extends Kind>(kind: K, items: unknown, existing: Records[K][]) => {
		const result: Records[K][] = [];
		for (const raw of list(items)) {
			const given = isRaw(raw) ? text(raw.id) : "";
			// It becomes part of a preference's key.
			const id = /^[\w-]+$/.test(given) ? given : newId();
			const before = existing.find((item) => item.id === id);
			const createdAt = before?.createdAt ?? order++;
			const record = isRaw(raw) ? parsers[kind](id, { ...before, ...raw, createdAt }) : null;
			if (!record) {
				plan.skipped++;
			} else if (!before) {
				plan.added++;
				result.push(record);
			} else if (JSON.stringify(record) === JSON.stringify(parsers[kind](id, { ...before }))) {
				plan.unchanged++;
			} else {
				plan.changed++;
				result.push(record);
			}
		}
		return result;
	};
	plan.policies = collect("policy", file.policies, current.policies);
	plan.contacts = collect("contact", file.contacts, current.contacts);
	plan.todos = collect("todo", file.todos, current.todos);
	return plan;
}
