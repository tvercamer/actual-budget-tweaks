import { onSyncedPref } from "@lib/actual/actual-api";
import { Page, setSidebarPages } from "@lib/actual/pages";
import { untrack } from "svelte";
import {
	Banknote,
	ChartColumn,
	ClipboardList,
	LayoutGrid,
	type LucideIcon,
	Settings2,
	Tag,
	Users,
} from "@lucide/svelte";

export interface NavItem {
	label: string;
	page: Page;
	icon: LucideIcon;
}

// Actual's sidebar menu ids, in its default order (actualbudget/actual#9193).
const ITEMS: NavItem[] = [
	{ label: "Budget", page: Page.Budget, icon: LayoutGrid },
	{ label: "Reports", page: Page.Reports, icon: ChartColumn },
	{ label: "Schedules", page: Page.Schedules, icon: ClipboardList },
	{ label: "Payees", page: Page.Payees, icon: Users },
	{ label: "Tags", page: Page.Tags, icon: Tag },
	{ label: "Rules", page: Page.Rules, icon: Settings2 },
	{ label: "Bank Sync", page: Page.BankSync, icon: Banknote },
];
const LOCKED: readonly Page[] = [Page.Budget, Page.Reports];
const SHOWN_BY_DEFAULT: readonly Page[] = [...LOCKED, Page.Schedules];

interface MenuEntry {
	item: NavItem;
	hidden: boolean;
	/** What Actual has saved, which can hide a page we always show. */
	hiddenInActual: boolean;
}

/** Actual's `sidebar-menu-items` pref, read the way Actual reads it: unknown ids dropped, missing ones slotted in at their default place. */
function parseMenu(raw: string | null): MenuEntry[] {
	const saved: MenuEntry[] = [];
	try {
		const parsed: unknown = raw ? JSON.parse(raw) : [];
		for (const entry of Array.isArray(parsed) ? parsed : []) {
			const item = ITEMS.find((i) => i.page === entry?.id);
			if (item && !saved.some((s) => s.item === item)) {
				const hiddenInActual = entry.hidden === true;
				saved.push({
					item,
					hidden: hiddenInActual && !LOCKED.includes(item.page),
					hiddenInActual,
				});
			}
		}
	} catch {
		saved.length = 0;
	}
	ITEMS.forEach((item, defaultIdx) => {
		if (saved.some((s) => s.item === item)) {
			return;
		}
		const at = saved.findIndex((s) => ITEMS.indexOf(s.item) > defaultIdx);
		const hidden = !SHOWN_BY_DEFAULT.includes(item.page);
		const entry = { item, hidden, hiddenInActual: hidden };
		saved.splice(at === -1 ? saved.length : at, 0, entry);
	});
	return saved;
}

let menu = $state(parseMenu(null));
// What Actual last reported, and whether to wait with showing it.
let reported: string | null = null;
let held = false;
let users = 0;
let stop: (() => void) | null = null;

/** Pages shown in the sidebar, in the order the user set in Actual. */
export function mainItems(): NavItem[] {
	return menu.filter((e) => !e.hidden).map((e) => e.item);
}

/** Every page of Actual's menu in the user's order, hidden ones included. */
export function menuOrder(): Page[] {
	return menu.map((e) => e.item.page);
}

/** Puts the menu in the order these pages have, and returns it as Actual's pref. */
export function reorderMenu(order: Page[]): string {
	menu = menu.toSorted((a, b) => order.indexOf(a.item.page) - order.indexOf(b.item.page));
	return JSON.stringify(menu.map((e) => ({ id: e.item.page, hidden: e.hiddenInActual })));
}

/** Pages the user moved under Settings. */
export function settingsItems(): NavItem[] {
	return menu.filter((e) => e.hidden).map((e) => e.item);
}

function showMenu(raw: string | null): void {
	const next = parseMenu(raw);
	menu = next;
	setSidebarPages(next.filter((e) => !e.hidden).map((e) => e.item.page));
}

/** Leaves the menu as it's shown until released, then takes over what Actual has. */
export function holdMenu(hold: boolean): void {
	held = hold;
	if (!hold) {
		showMenu(reported);
	}
}

/** Follows Actual's sidebar menu settings while a component that reads them is mounted. */
export function trackSidebarMenu(): () => void {
	// The bridge answers synchronously; reading `menu` here would make the caller's effect depend on it.
	untrack(() => {
		if (users++ === 0) {
			stop = onSyncedPref("sidebar-menu-items", (raw) => {
				reported = raw;
				if (!held) {
					showMenu(raw);
				}
			});
		}
	});
	return () => {
		if (--users === 0) {
			stop?.();
			stop = null;
		}
	};
}
