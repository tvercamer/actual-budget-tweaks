import { dismissNotification, notify } from "@lib/actual/actual-api";
import { isoDate } from "@lib/format/months";
import { lastShown, rememberShown } from "@lib/last-shown";
import { createLogger } from "@lib/logger";
import { toRemind, type Reminded } from "./reminders";
import { readRecords } from "./store.svelte";
import { plainText } from "./text";

const log = createLogger("insurance");

const REMINDED_KEY = "insurance-reminded";
const MAX_LENGTH = 140;

const shorten = (text: string): string =>
	text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH).trimEnd()}…` : text;

/**
 * Shows a toast for the items to check whose reminder date has come: when Actual opens, and when
 * its tab is returned to on a later day. Returns a cleanup.
 */
export function followReminders(open: () => void): () => void {
	let toast: string | null = null;
	let checked = "";
	let stopped = false;

	const clear = () => {
		if (toast) {
			void dismissNotification(toast);
			toast = null;
		}
	};

	async function check(): Promise<void> {
		const today = isoDate();
		if (checked === today) {
			return;
		}
		checked = today;
		try {
			const { todos, policies } = await readRecords();
			const last = lastShown<Reminded>(REMINDED_KEY, { date: "", ids: [] });
			const due = toRemind(todos, today, last);
			if (!due.length || stopped) {
				return;
			}
			const [first] = due;
			const policy = policies.find(({ id }) => id === first.policyId);
			clear();
			toast = await notify(
				{
					title: policy && due.length === 1 ? `Reminder: ${policy.name}` : "Insurance reminder",
					message:
						due.length === 1
							? shorten(plainText(first.text))
							: `${due.length} items to check are due.`,
					sticky: true,
				},
				{ title: "Open", action: open },
			);
			rememberShown(REMINDED_KEY, { date: today, ids: due.map(({ id }) => id) });
			if (stopped) {
				clear();
			}
		} catch (err) {
			// Tried again when the tab is next returned to.
			checked = "";
			log.warn("failed to check the reminders", err);
		}
	}

	const onFocus = () => void check();
	window.addEventListener("focus", onFocus);
	void check();
	return () => {
		stopped = true;
		window.removeEventListener("focus", onFocus);
		clear();
	};
}
