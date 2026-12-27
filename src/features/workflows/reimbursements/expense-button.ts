import { FOCUS_KEY, SELECT_CELL, TRANSACTION_FORM, TRANSACTION_TABLE } from "@lib/actual-dom";
import { notify } from "@lib/actual/actual-api";
import { findAccountToolbar } from "@lib/actual/native-ui";
import { isMobileView, matchesPage, Page } from "@lib/actual/pages";
import { watchDom } from "@lib/dom/dom-watcher";
import { getCurrentPath } from "@lib/dom/route-watcher";
import { type Mounted, mountToNodeWithReturn } from "@lib/dom/svelte";
import { isUuid, UUID } from "@lib/ids";
import { createLogger } from "@lib/logger";
import ShareDialog from "./components/ShareDialog.svelte";
import ExpenseButton from "./ExpenseButton.svelte";
import { load, readExpense } from "./lib/store.svelte";

const log = createLogger("reimbursements");

const OURS = "data-abt-reimburse";
const ROW = `${TRANSACTION_TABLE} ${FOCUS_KEY}`;
const CHECKED = `${SELECT_CELL} svg`;
const PHONE_PATH = new RegExp(`^/transactions/(${UUID})$`);

/** The transaction to ask for: the only one selected in the table, or the one open on a phone. */
function currentTransaction(): string | null {
	if (isMobileView()) {
		return getCurrentPath().match(PHONE_PATH)?.[1] ?? null;
	}
	if (!matchesPage(Page.Accounts)) {
		return null;
	}
	const selected = [...document.querySelectorAll<HTMLElement>(ROW)]
		.filter((row) => row.querySelector(CHECKED))
		.map((row) => row.dataset.focusKey ?? "")
		.filter(isUuid);
	return selected.length === 1 ? selected[0] : null;
}

/** Adds a button to ask for a reimbursement to a selected or opened expense. Returns a cleanup. */
export function addExpenseButton(): () => void {
	let button: (Mounted & { id: string }) | null = null;
	let dialog: Mounted | null = null;

	const removeButton = () => {
		button?.destroy();
		button = null;
	};
	const closeDialog = () => {
		dialog?.destroy();
		dialog = null;
	};

	async function open(id: string) {
		try {
			const [expense] = await Promise.all([readExpense(id), load()]);
			if (!expense) {
				await notify({ message: "Only an expense can be reimbursed, not income or a transfer." });
				return;
			}
			closeDialog();
			dialog = mountToNodeWithReturn(ShareDialog, { expense, onClose: closeDialog });
			document.body.append(dialog.node);
		} catch (err) {
			log.error("failed to open", err);
		}
	}

	function place(node: HTMLElement): boolean {
		if (isMobileView()) {
			// Before Delete transaction, which comes last.
			const last = document.querySelector(TRANSACTION_FORM)?.lastElementChild;
			last?.before(node);
			node.style.marginTop = "16px";
			return !!last;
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

	const stop = watchDom(() => {
		const id = currentTransaction();
		if (button?.node.isConnected && button.id === id) {
			return;
		}
		removeButton();
		if (!id) {
			return;
		}
		const mounted = mountToNodeWithReturn(ExpenseButton, {
			phone: isMobileView(),
			onOpen: () => void open(id),
		});
		mounted.node.setAttribute(OURS, "");
		mounted.node.style.alignSelf = "center";
		if (place(mounted.node)) {
			button = { ...mounted, id };
		} else {
			mounted.destroy();
		}
	});
	return () => {
		stop();
		removeButton();
		closeDialog();
	};
}
