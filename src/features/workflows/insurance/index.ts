import {
	addNativeNavLink,
	followOverlayPage,
	openOverlayPage,
	stayThroughUndo,
} from "@features/core/overlay-page";
import { NAV_BORDER_CSS } from "@features/layout/borders";
import { defineSetting } from "@features/types";
import { icon } from "@lib/icons";
import { Page } from "@lib/actual/pages";
import Insurance from "./Insurance.svelte";
import { followReminders } from "./lib/remind";
import { insurance } from "./lib/store.svelte";

export function openInsurance(): void {
	openOverlayPage(Page.Insurance, Insurance);
}

/** Experimental: a page for what each insurance covers, costs and how to use it. */
export const insurancePage = defineSetting({
	type: "checkbox",
	label: "Insurance",
	description:
		"A page for your insurances and how to use them, opened from the sidebar, with reminders.",
	icon: "shield",
	experimental: true,
	writes:
		"Saves the insurance page's own records in the budget when you add, edit, reorder, import or delete them. The people on it are Portfolio's owners. Your categories and transactions in Actual are never changed.",
	context: {
		key: "insurance",
		defaultValue: false,
	},
	css: () => NAV_BORDER_CSS,
	init: () => {
		const stopFollowing = followOverlayPage(Page.Insurance, openInsurance);
		const removeLink = addNativeNavLink({
			attr: "data-abt-insurance-link",
			label: "Insurance",
			iconSvg: icon("shield", { size: 15 }),
			page: Page.Insurance,
			open: openInsurance,
		});
		const stopUndo = stayThroughUndo(Page.Insurance, openInsurance);
		const stopReminders = followReminders(() => {
			insurance.tab = "overview";
			openInsurance();
		});
		return () => {
			stopReminders();
			stopUndo();
			removeLink();
			stopFollowing();
		};
	},
});
