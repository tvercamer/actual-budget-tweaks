/** The saved ids, or none when nothing usable is saved. */
export function parseOrder(raw: string | null): string[] {
	try {
		const parsed: unknown = raw ? JSON.parse(raw) : [];
		return Array.isArray(parsed)
			? [...new Set(parsed.filter((id): id is string => typeof id === "string"))]
			: [];
	} catch {
		return [];
	}
}

/**
 * One list of Actual's pages and ours. Actual keeps the order of its own, which can change without
 * us, so each of ours stays behind the page of Actual's it was saved after. New ones go last.
 */
export function mergeOrder(actual: string[], ours: string[], saved: string[]): string[] {
	const first: string[] = [];
	const behind = new Map(actual.map((id) => [id, [] as string[]]));
	let group = first;
	for (const id of saved) {
		const own = behind.get(id);
		if (own) {
			group = own;
		} else if (ours.includes(id)) {
			group.push(id);
		}
	}
	return [
		...first,
		...actual.flatMap((id) => [id, ...behind.get(id)!]),
		...ours.filter((id) => !saved.includes(id)),
	];
}

/** Makes the move that put the shown pages in the order `shown`, in the list that has them all. */
export function applyMove(all: string[], shown: string[]): string[] {
	const before = all.filter((id) => shown.includes(id));
	const without = (ids: string[], id: string) => ids.filter((other) => other !== id);
	if (before.join() === shown.join()) {
		return all;
	}
	const moved = shown.find((id) => without(before, id).join() === without(shown, id).join());
	if (!moved) {
		return all;
	}
	const rest = without(all, moved);
	const previous = shown[shown.indexOf(moved) - 1];
	rest.splice(previous ? rest.indexOf(previous) + 1 : 0, 0, moved);
	return rest;
}
