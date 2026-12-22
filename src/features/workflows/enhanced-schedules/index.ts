import {
	addNativeNavLink,
	followOverlayPage,
	openOverlayPage,
	stayThroughUndo,
} from "@features/core/overlay-page";
import { NAV_BORDER_CSS } from "@features/layout/borders";
import { defineSetting } from "@features/types";
import { Page } from "@lib/actual/pages";
import { icon } from "@lib/icons";
import EnhancedSchedules from "./EnhancedSchedules.svelte";

export function openEnhancedSchedules(): void {
	openOverlayPage(Page.EnhancedSchedules, EnhancedSchedules);
}

/** Experimental: a page that turns a spreadsheet of dated payments into Actual schedules. */
export const enhancedSchedulesPage = defineSetting({
	type: "checkbox",
	label: "Enhanced Schedules",
	description:
		"A page to import payments whose amount changes each time, such as a loan's, from an Excel file.",
	icon: "calendarArrowDown",
	experimental: true,
	platform: "all",
	writes:
		"Creates, updates and deletes schedules and their rules in Actual when you import a file, schedule more of it or remove it, and saves the imported payments in the budget. Schedules you made yourself are never changed.",
	context: {
		key: "enhanced-schedules",
		defaultValue: false,
	},
	css: () => NAV_BORDER_CSS,
	init: () => {
		const stopFollowing = followOverlayPage(Page.EnhancedSchedules, openEnhancedSchedules);
		const removeLink = addNativeNavLink({
			attr: "data-abt-enhanced-schedules-link",
			label: "Enhanced Schedules",
			iconSvg: icon("calendarArrowDown", { size: 15 }),
			page: Page.EnhancedSchedules,
			open: openEnhancedSchedules,
		});
		const stopUndo = stayThroughUndo(Page.EnhancedSchedules, openEnhancedSchedules);
		return () => {
			stopUndo();
			removeLink();
			stopFollowing();
		};
	},
});
