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
import Portfolio from "./Portfolio.svelte";

export function openPortfolio(): void {
	openOverlayPage(Page.Portfolio, Portfolio);
}

/** Experimental: a page for investments, worked out from the purchases and sales you record. */
export const portfolioPage = defineSetting({
	type: "checkbox",
	label: "Portfolio",
	description: "A page for tracking your investments, opened from the sidebar.",
	icon: "portfolio",
	experimental: true,
	platform: "all",
	writes:
		"Saves the portfolio's own records in the budget when you add, edit, reorder, import or delete them, or update prices. Update Accounts adds a transaction to each linked account in Actual whose balance differs, and its bank or broker as a payee if that's new. Nothing else in Actual is changed.",
	context: {
		key: "portfolio",
		defaultValue: false,
	},
	css: () => NAV_BORDER_CSS,
	init: () => {
		const stopFollowing = followOverlayPage(Page.Portfolio, openPortfolio);
		const removeLink = addNativeNavLink({
			attr: "data-abt-portfolio-link",
			label: "Portfolio",
			iconSvg: icon("portfolio", { size: 15 }),
			page: Page.Portfolio,
			open: openPortfolio,
		});
		const stopUndo = stayThroughUndo(Page.Portfolio, openPortfolio);
		return () => {
			stopUndo();
			removeLink();
			stopFollowing();
		};
	},
});
