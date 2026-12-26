import { defineSetting } from "@features/types";
import { findAccountToolbar } from "@lib/actual/native-ui";
import { currentAccountId, isMobileView } from "@lib/actual/pages";
import { watchDom } from "@lib/dom/dom-watcher";
import { type Mounted, mountToNodeWithReturn } from "@lib/dom/svelte";
import Details from "./Details.svelte";
import DetailsButton from "./DetailsButton.svelte";

const OURS = "data-abt-account-details";

let button: Mounted | null = null;
// Not inside the button: Actual redrawing its toolbar would close the form while it's filled in.
let dialog: (Mounted & { accountId: string }) | null = null;

function closeDialog() {
	dialog?.destroy();
	dialog = null;
}

function openDialog() {
	const accountId = currentAccountId();
	if (!accountId) {
		return;
	}
	closeDialog();
	const mounted = mountToNodeWithReturn(Details, { accountId, onClose: closeDialog });
	mounted.node.setAttribute(OURS, "");
	document.body.append(mounted.node);
	dialog = { ...mounted, accountId };
}

/** Puts the button with the toolbar's actions, or in a phone's header before Add transaction. */
function place(node: HTMLElement): boolean {
	if (isMobileView()) {
		const actions = document.querySelector("h1")?.nextElementSibling;
		actions?.prepend(node);
		return !!actions;
	}
	const toolbar = findAccountToolbar();
	// Before Actual's empty flex spacer.
	const spacer = [...(toolbar?.children ?? [])].find((child) => child.matches(":empty"));
	if (spacer) {
		spacer.before(node);
	} else {
		toolbar?.append(node);
	}
	return !!toolbar;
}

function sync() {
	const accountId = currentAccountId();
	if (dialog && dialog.accountId !== accountId) {
		closeDialog();
	}
	if (!accountId) {
		button?.destroy();
		button = null;
		return;
	}
	if (button?.node.isConnected) {
		return;
	}
	button?.destroy();
	button = mountToNodeWithReturn(DetailsButton, { iconOnly: isMobileView(), onOpen: openDialog });
	button.node.setAttribute(OURS, "");
	button.node.style.alignSelf = "center";
	if (!place(button.node)) {
		button.destroy();
		button = null;
	}
}

export const accountDetails = defineSetting({
	type: "checkbox",
	label: "Account details",
	description:
		"Adds a Details button to each account, to keep its bank, account number, cards and more.",
	group: "Accounts",
	icon: "wallet",
	platform: "all",
	writes:
		"Saves the details you enter in the budget, where everyone who can open it can read them. Your transactions are never changed.",
	context: {
		key: "account-details",
		defaultValue: true,
	},
	init: () => {
		const stop = watchDom(sync);
		return () => {
			stop();
			closeDialog();
			button?.destroy();
			button = null;
		};
	},
});
