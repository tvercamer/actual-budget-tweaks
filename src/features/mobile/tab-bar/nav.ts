import { OVERLAY_LINK_ATTR } from "@features/core/overlay-page";
import {
	Bell,
	CalendarDays,
	ChartColumn,
	Circle,
	CreditCard,
	type LucideIcon,
	PiggyBank,
	Settings,
	Settings2,
	Store,
	Wallet,
} from "@lucide/svelte";

/** Actual's slide-up drawer of page links, shown on its main mobile pages. */
/** On <html> while the tab bar shows, for other tweaks that sit above it. */
export const TAB_BAR_ATTR = "data-abt-m-tabbar";
export const ADD_PATH = "/transactions/new";
/** The tabs either side of the add button; everything else in Actual's drawer goes under More. */
export const PRIMARY = ["/budget", "/accounts", "/reports"];

const ICONS: Record<string, LucideIcon> = {
	"/budget": Wallet,
	"/accounts": PiggyBank,
	"/reports": ChartColumn,
	"/schedules": CalendarDays,
	"/payees": Store,
	"/rules": Settings2,
	"/bank-sync": CreditCard,
	"/settings": Settings,
	"/notifications": Bell,
};

export interface NavLink {
	path: string;
	label: string;
	icon: LucideIcon;
	/** An ABT page's link: opened by clicking it, since Actual's router doesn't know its path. */
	overlay?: { el: HTMLAnchorElement; svg: string; active: boolean };
}

/** Actual's own links, so its labels (translated) and its choice of pages carry over. */
export function readLinks(nav: Element): NavLink[] {
	return [...nav.querySelectorAll<HTMLAnchorElement>("a[href]")].map((a) => {
		const path = new URL(a.href).pathname;
		const link: NavLink = {
			path,
			label: a.textContent?.trim() || path.slice(1),
			icon: ICONS[path] ?? Circle,
		};
		if (a.hasAttribute(OVERLAY_LINK_ATTR)) {
			link.overlay = {
				el: a,
				svg: a.querySelector("svg")?.outerHTML ?? "",
				active: a.dataset.active === "true",
			};
		}
		return link;
	});
}

/** An ABT page covers Actual's, so while one is open none of Actual's own links is current. */
export function isActive(link: NavLink, current: string, links: NavLink[]): boolean {
	if (link.overlay) {
		return link.overlay.active;
	}
	if (links.some((l) => l.overlay?.active)) {
		return false;
	}
	return current === link.path || current.startsWith(`${link.path}/`);
}
