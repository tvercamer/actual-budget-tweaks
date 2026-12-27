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
import { addExpenseButton } from "./expense-button";
import { followRepayments } from "./notice";
import Reimbursements from "./Reimbursements.svelte";

export function openReimbursements(): void {
	openOverlayPage(Page.Reimbursements, Reimbursements);
}

/** A page for what others still have to pay back, which their payments close by themselves. */
export const reimbursementsPage = defineSetting({
	type: "checkbox",
	label: "Reimbursements",
	description:
		"A page for who owes you money and how much. It closes by itself when their payment comes in.",
	icon: "handCoins",
	platform: "all",
	writes:
		"Saves who owes you what in the budget when you add, change or answer something, and adds a payee for someone new. What's paid back is worked out from your transactions, which only change when you choose where to put a repayment.",
	context: {
		key: "reimbursements",
		defaultValue: true,
	},
	css: () => NAV_BORDER_CSS,
	init: () => {
		const stopFollowing = followOverlayPage(Page.Reimbursements, openReimbursements);
		const removeLink = addNativeNavLink({
			attr: "data-abt-reimbursements-link",
			label: "Reimbursements",
			phoneLabel: "Reimburse",
			iconSvg: icon("handCoins", { size: 15 }),
			page: Page.Reimbursements,
			open: openReimbursements,
		});
		const stopUndo = stayThroughUndo(Page.Reimbursements, openReimbursements);
		const stopNotices = followRepayments(openReimbursements);
		const removeButton = addExpenseButton();
		return () => {
			removeButton();
			stopNotices();
			stopUndo();
			removeLink();
			stopFollowing();
		};
	},
});
