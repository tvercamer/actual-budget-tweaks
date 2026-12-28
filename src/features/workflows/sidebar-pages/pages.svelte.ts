import type { CheckboxSetting } from "@features/types";
import {
	enhancedSchedulesPage,
	openEnhancedSchedules,
} from "@features/workflows/enhanced-schedules";
import { graphView, openGraphView } from "@features/workflows/graph-view";
import { insurancePage, openInsurance } from "@features/workflows/insurance";
import { openPortfolio, portfolioPage } from "@features/workflows/portfolio";
import { openReimbursements, reimbursementsPage } from "@features/workflows/reimbursements";
import { type NavItem, mainItems } from "@features/workflows/sidebar/lib/menu.svelte";
import { openCalendar, spendingCalendar } from "@features/workflows/spending-calendar";
import { Page } from "@lib/actual/pages";
import { storedValue } from "@lib/stored.svelte";
import {
	CalendarArrowDown,
	CalendarDays,
	HandCoins,
	Network,
	Shield,
	TrendingUp,
} from "@lucide/svelte";
import { pageOrder, trackPageOrder } from "./saved-order.svelte";

export interface SidebarPage extends NavItem {
	/** Opens one of our pages, which Actual's router doesn't know. */
	open?: () => void;
}

interface OwnPage extends SidebarPage {
	setting: CheckboxSetting<any>;
	open: () => void;
}

// A function, as these features' modules may still be loading when this one runs.
const ownPages = (): OwnPage[] => [
	{
		page: Page.Calendar,
		label: "Calendar",
		icon: CalendarDays,
		setting: spendingCalendar,
		open: () => openCalendar(),
	},
	{ page: Page.Graph, label: "Graph", icon: Network, setting: graphView, open: openGraphView },
	{
		page: Page.Portfolio,
		label: "Portfolio",
		icon: TrendingUp,
		setting: portfolioPage,
		open: openPortfolio,
	},
	{
		page: Page.Insurance,
		label: "Insurance",
		icon: Shield,
		setting: insurancePage,
		open: openInsurance,
	},
	{
		page: Page.EnhancedSchedules,
		label: "Enhanced Schedules",
		icon: CalendarArrowDown,
		setting: enhancedSchedulesPage,
		open: openEnhancedSchedules,
	},
	{
		page: Page.Reimbursements,
		label: "Reimbursements",
		icon: HandCoins,
		setting: reimbursementsPage,
		open: openReimbursements,
	},
];

/** The pages in the sidebar, Actual's and ours, in order. Call it while a component initialises. */
export function sidebarPages(): { readonly current: SidebarPage[] } {
	$effect(() => trackPageOrder());
	const own = ownPages().map((page) => ({
		page,
		on: storedValue<boolean>(() => page.setting.context),
	}));
	const pages = $derived.by(() => {
		const shown: SidebarPage[] = [
			...mainItems(),
			...own.filter(({ on }) => on.current).map(({ page }) => page),
		];
		return pageOrder().flatMap((id) => shown.filter(({ page }) => page === id));
	});
	return {
		get current() {
			return pages;
		},
	};
}
