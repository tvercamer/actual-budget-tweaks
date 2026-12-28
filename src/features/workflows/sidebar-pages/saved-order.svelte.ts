import {
	holdMenu,
	menuOrder,
	reorderMenu,
	trackSidebarMenu,
} from "@features/workflows/sidebar/lib/menu.svelte";
import { dispatch, onSyncedPref } from "@lib/actual/actual-api";
import { OVERLAY_PAGES, type Page } from "@lib/actual/pages";
import { untrack } from "svelte";
import { applyMove, mergeOrder, parseOrder } from "./order";

/** One of Actual's synced preferences, so the order follows the budget to every device. */
const KEY = "abt-sidebar-order";

let saved = $state.raw<string[]>([]);
// What Actual last reported, and how many saves are still running.
let reported: string | null = null;
let saving = 0;
let users = 0;
let stop: (() => void) | null = null;

/** Every page the sidebar can have, in the user's order, hidden and switched-off ones included. */
export function pageOrder(): Page[] {
	return mergeOrder(menuOrder(), [...OVERLAY_PAGES], saved) as Page[];
}

/** Follows the saved order while something that reads it is mounted. */
export function trackPageOrder(): () => void {
	const stopMenu = trackSidebarMenu();
	// The bridge can answer synchronously, and the caller's effect shouldn't depend on `saved`.
	untrack(() => {
		if (users++ === 0) {
			stop = onSyncedPref(KEY, (raw) => {
				reported = raw;
				if (!saving) {
					saved = parseOrder(raw);
				}
			});
		}
	});
	return () => {
		stopMenu();
		if (--users === 0) {
			stop?.();
			stop = null;
		}
	};
}

/** Calls back now and whenever the order changes, for code outside a component. */
export function onPageOrder(listener: () => void): () => void {
	return $effect.root(() => {
		$effect(() => trackPageOrder());
		$effect(() => {
			pageOrder();
			untrack(listener);
		});
	});
}

/** Saves the order the shown pages were put in. */
export async function savePageOrder(shown: string[]): Promise<void> {
	const order = applyMove(pageOrder(), shown) as Page[];
	// Shown at once. Until the last of several quick moves is saved, Actual still reports the
	// earlier ones, which would put the pages back for a moment.
	saving++;
	holdMenu(true);
	saved = order;
	const menu = reorderMenu(order);
	try {
		const result = await dispatch<{ error?: { message?: string } } | null>("saveSyncedPrefs", {
			// Actual's own list too, so its settings and its own sidebar agree.
			prefs: { [KEY]: JSON.stringify(order), "sidebar-menu-items": menu },
		});
		if (result?.error) {
			throw new Error(result.error.message ?? "Couldn't save the order.");
		}
	} finally {
		if (--saving === 0) {
			// Also puts back an order that couldn't be saved.
			saved = parseOrder(reported);
			holdMenu(false);
		}
	}
}
