import { matchesPage, Page } from "@lib/actual/pages";
import { watchDom } from "@lib/dom/dom-watcher";
import { type Mounted, mountToNodeWithReturn } from "@lib/dom/svelte";
import { extendAddMenu, PLACEHOLDER, removeAt } from "./dashboard";
import Widget from "./Widget.svelte";

/** On a dashboard's cell with our widget in it. */
export const HOST_ATTR = "data-abt-loans-host";
// Actual shows each widget's menu, marked this way, only while the dashboard is being arranged.
const EDITING = ".react-grid-item .hover-visible.non-draggable-area";

/** Draws the loans over each Text widget that holds their place. Returns a cleanup. */
export function showWidgets(onOpen: () => void): () => void {
	const dashboard = $state({ editing: false });
	const mounted = new Map<HTMLElement, Mounted>();

	const remove = (item: HTMLElement) => {
		const inOrder = [...mounted.keys()]
			.map((host) => ({ host, rect: host.getBoundingClientRect() }))
			.sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left);
		return removeAt(
			inOrder.findIndex(({ host }) => host === item),
			inOrder.length,
		);
	};

	const stop = watchDom(() => {
		for (const [item, widget] of mounted) {
			if (!item.isConnected) {
				widget.destroy();
				mounted.delete(item);
			}
		}
		if (!matchesPage(Page.Reports) || !document.querySelector("[data-abt-reports-dashboard]")) {
			return;
		}
		extendAddMenu();
		const editing = !!document.querySelector(EDITING);
		if (dashboard.editing !== editing) {
			dashboard.editing = editing;
		}
		for (const item of document.querySelectorAll<HTMLElement>(".react-grid-item")) {
			if (!mounted.has(item) && item.textContent?.includes(PLACEHOLDER)) {
				item.setAttribute(HOST_ATTR, "");
				const widget = mountToNodeWithReturn(Widget, {
					dashboard,
					onOpen,
					onRemove: () => remove(item),
				});
				item.appendChild(widget.node);
				mounted.set(item, widget);
			}
		}
	});

	return () => {
		stop();
		for (const [item, widget] of mounted) {
			widget.destroy();
			item.removeAttribute(HOST_ATTR);
		}
		mounted.clear();
	};
}
