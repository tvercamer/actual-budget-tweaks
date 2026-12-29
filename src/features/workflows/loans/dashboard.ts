import {
	loadPages,
	removeWidget,
	type WidgetRecord,
} from "@features/workflows/income-breakdown/dashboard";
import { invalidateQueries, markMenuKeys, query, send } from "@lib/actual/actual-api";

/*
 * Like the income breakdown, the widget is a Text widget with this text, so Actual saves, places and
 * resizes it; the loans are drawn over it. A standard Actual shows the text.
 */
export const PLACEHOLDER = "Your loans show here with Actual Budget Tweaks.";
const ADD_MENU_KEYS = ["cash-flow-card", "net-worth-card", "markdown-card", "custom-report"];
const OUR_KEY = "loans";

async function currentDashboard(): Promise<string | undefined> {
	const [, id] = location.pathname.match(/^\/reports\/([^/?#]+)/) ?? [];
	return id ? decodeURIComponent(id) : (await loadPages())[0]?.id;
}

const isOurs = ({ type, meta }: WidgetRecord): boolean =>
	type === "markdown-card" &&
	(typeof meta === "string" ? meta : JSON.stringify(meta ?? "")).includes(PLACEHOLDER);

/** Removes the widget that's `at` in reading order, of `count`: the dashboard's cells have no ids. */
export async function removeAt(at: number, count: number): Promise<void> {
	const [widgets, page] = await Promise.all([
		query<WidgetRecord[]>("dashboard"),
		currentDashboard(),
	]);
	const ours = widgets
		.filter((widget) => isOurs(widget) && widget.dashboard_page_id === page)
		.sort((a, b) => a.y - b.y || a.x - b.x);
	if (ours.length !== count) {
		throw new Error(`${ours.length} loans widgets saved, ${count} on the page`);
	}
	await removeWidget(ours[at]);
}

async function addWidget(): Promise<void> {
	const page = await currentDashboard();
	if (page) {
		await send("dashboard-add-widget", {
			type: "markdown-card",
			width: 4,
			height: 2,
			meta: { content: PLACEHOLDER },
			dashboard_page_id: page,
		});
		invalidateQueries(["dashboards"]);
	}
}

/** Adds "Loans" after "Text widget" in the dashboard's Add widget menu, once. */
export function extendAddMenu(): void {
	const menus = document.querySelectorAll<HTMLElement>("[data-popover]");
	if (!menus.length) {
		return;
	}
	markMenuKeys();
	for (const menu of menus) {
		const item = (key: string) =>
			menu.querySelector<HTMLButtonElement>(`button[data-abt-menu-key="${key}"]`);
		const anchor = item("markdown-card");
		if (anchor && !item(OUR_KEY) && ADD_MENU_KEYS.every(item)) {
			anchor.after(menuItem(anchor));
		}
	}
}

// A copy of Actual's own item, so it takes its look. Its hover is React state, so it's redrawn here.
function menuItem(template: HTMLButtonElement): HTMLButtonElement {
	const button = template.cloneNode(false) as HTMLButtonElement;
	for (const { name } of [...button.attributes]) {
		if (name.startsWith("aria-") || name.startsWith("data-") || name === "id") {
			button.removeAttribute(name);
		}
	}
	button.type = "button";
	button.dataset.abtMenuKey = OUR_KEY;
	button.textContent = "Loans";
	button.addEventListener("pointerenter", () => {
		button.style.backgroundColor = "var(--color-menuItemBackgroundHover)";
		button.style.color = "var(--color-menuItemTextHover)";
	});
	button.addEventListener("pointerleave", () => {
		button.style.removeProperty("background-color");
		button.style.removeProperty("color");
	});
	button.addEventListener("click", (e) => {
		e.preventDefault();
		e.stopPropagation();
		// Actual's menu closes on Escape.
		button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		void addWidget();
	});
	return button;
}
