import { type PriorityValue, comparePriority, priorityLabel } from "./constants";

/** The names people gave to priorities, by number. */
export type PriorityNames = Record<string, string>;

export const MAX_PRIORITY = 999;
export const MAX_NAME_LENGTH = 40;

export const isPriority = (value: unknown): value is number =>
	Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_PRIORITY;

/** Checks every entry, as synced data can come from another version, and drops empty names. */
export function cleanPriorityNames(raw: unknown): PriorityNames {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return {};
	}
	return Object.fromEntries(
		Object.entries(raw).flatMap(([key, value]) => {
			const name = typeof value === "string" ? value.trim().slice(0, MAX_NAME_LENGTH).trim() : "";
			return name && isPriority(Number(key)) && String(Number(key)) === key ? [[key, name]] : [];
		}),
	);
}

export function parsePriorityNames(raw: string | null): PriorityNames {
	try {
		return cleanPriorityNames(JSON.parse(raw ?? "null"));
	} catch {
		return {};
	}
}

const nameIn = (names: PriorityNames, priority: PriorityValue): string | undefined =>
	priority == null ? undefined : names[priority];

/** "Health (priority 1)", or "Priority 1" without a name. */
export function namedPriority(names: PriorityNames, priority: PriorityValue): string {
	const name = nameIn(names, priority);
	return name ? `${name} (priority ${priority})` : priorityLabel(priority);
}

/** The same within a sentence: "Health (priority 1)" or "priority 1". */
export const namedPriorityInText = (names: PriorityNames, priority: PriorityValue): string =>
	nameIn(names, priority) ? namedPriority(names, priority) : priorityLabel(priority).toLowerCase();

/** Just "Health", or "1" without a name, where there's little room. */
export const shortPriority = (names: PriorityNames, priority: number): string =>
	nameIn(names, priority) ?? String(priority);

/** The priorities that have a name or are in use, lowest first. */
export const knownPriorities = (names: PriorityNames, used: number[] = []): number[] =>
	[...new Set([...Object.keys(names).map(Number), ...used])].sort(comparePriority);
