import { dispatch, onSyncedPref } from "@lib/actual/actual-api";
import type { PriorityValue } from "./constants";
import {
	type PriorityNames,
	cleanPriorityNames,
	knownPriorities,
	namedPriority,
	namedPriorityInText,
	parsePriorityNames,
	shortPriority,
} from "./priority-names";

/** One of Actual's synced preferences, so the names belong to the budget and reach every device. */
const KEY = "abt-priority-names";

let names = $state.raw<PriorityNames>({});
let enabled = $state(false);

/** Without names while the feature is off, so everything reads as plain numbers. */
export const priorityNames = {
	get current() {
		return names;
	},
	get enabled() {
		return enabled;
	},
	title: (priority: PriorityValue) => namedPriority(names, priority),
	inText: (priority: PriorityValue) => namedPriorityInText(names, priority),
	short: (priority: number) => shortPriority(names, priority),
	/** Those with a name and those in `used`, lowest first. */
	known: (used?: number[]) => knownPriorities(names, used),
};

/** Follows the open budget's names, also as they change on another device. */
export function followPriorityNames(): () => void {
	enabled = true;
	const stop = onSyncedPref(KEY, (raw) => (names = parsePriorityNames(raw)));
	return () => {
		stop();
		names = {};
		enabled = false;
	};
}

export async function savePriorityNames(next: PriorityNames): Promise<void> {
	const clean = cleanPriorityNames(next);
	// Through Actual's store, which is what reports the change back. It can't delete a preference,
	// so no names is an empty one.
	const result = await dispatch<{ error?: { message?: string } } | null>("saveSyncedPrefs", {
		prefs: { [KEY]: Object.keys(clean).length ? JSON.stringify(clean) : null },
	});
	if (result?.error) {
		throw new Error(result.error.message ?? "Couldn't save the names.");
	}
}
