import { followOverlayPage, openOverlayPage, stayThroughUndo } from "@features/core/overlay-page";
import { defineSetting } from "@features/types";
import { navigate } from "@lib/actual/actual-api";
import { matchesPage, Page } from "@lib/actual/pages";
import { watchDom } from "@lib/dom/dom-watcher";
import { getCurrentPath } from "@lib/dom/route-watcher";
import Loans from "./Loans.svelte";
import { HOST_ATTR, showWidgets } from "./hosts.svelte";

const show = () => openOverlayPage(Page.Loans, Loans);

// Until when Reports may still be on its way; it first redirects to a dashboard.
const ARRIVES = 5000;
let expected = 0;

const onDashboard = () =>
	/^\/reports\/./.test(getCurrentPath()) &&
	!!document.querySelector("[data-abt-reports-dashboard] .react-grid-layout");

/** Opens the report over Reports, going there first from another page. */
export function openLoans(): void {
	if (matchesPage(Page.Loans) || onDashboard()) {
		show();
		return;
	}
	expected = Date.now() + ARRIVES;
	navigate(`/${Page.Reports}`);
}

function openOnArrival(): void {
	if (expected && onDashboard()) {
		const inTime = Date.now() < expected;
		expected = 0;
		if (inTime) {
			show();
		}
	}
}

/** A report on loans with a fixed repayment table, as Belgian lenders give, and repaying them early. */
export const loansReport = defineSetting({
	type: "checkbox",
	label: "Loans report",
	description:
		"Adds Loans to the reports' widget menu: what's left of the loans in your schedules, and what repaying early would change.",
	group: "Reports",
	icon: "interest",
	platform: "all",
	writes:
		"Saves a loan's name, fee, rate, planned early repayments and imported table in the budget when you add or edit them. Your transactions and schedules are never changed.",
	context: {
		key: "loans",
		defaultValue: true,
	},
	css: () => `
		/* Its own button replaces the Text widget's menu, and its text is under the loans. */
		[${HOST_ATTR}] .hover-visible {
			display: none;
		}

		/* Keeps the grid's resize handle above the loans. */
		[${HOST_ATTR}] > .react-resizable-handle {
			z-index: 2;
		}
	`,
	init: () => {
		const stopFollowing = followOverlayPage(Page.Loans, show);
		const stopUndo = stayThroughUndo(Page.Loans, show);
		const stopWidgets = showWidgets(openLoans);
		const stopArriving = watchDom(openOnArrival);
		return () => {
			stopArriving();
			stopWidgets();
			stopUndo();
			stopFollowing();
		};
	},
});
