import { defineSetting } from "@features/types";
import PageOrder from "./PageOrder.svelte";

/** Also in the live sidebar's Customize panel; this one is there for Actual's own sidebar too. */
export const sidebarPageOrder = defineSetting({
	type: "custom",
	label: "Page order",
	description:
		"Drag the sidebar's pages into the order you want, or use the arrow keys. Settings stays last.",
	context: {
		key: "sidebar-page-order",
		defaultValue: null,
	},
	component: PageOrder,
	init: () => {},
});
