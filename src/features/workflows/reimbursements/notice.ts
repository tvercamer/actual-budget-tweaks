import { dismissNotification, notify, onImported, type ImportResult } from "@lib/actual/actual-api";
import { fmtMoney } from "@lib/format/currency";
import { createLogger } from "@lib/logger";
import { readAll } from "./lib/store.svelte";

const log = createLogger("reimbursements");

/** Says after a bank sync or import which reimbursements it paid back. Returns a cleanup. */
export function followRepayments(open: () => void): () => void {
	let toast: string | null = null;

	async function check({ added, matched }: ImportResult): Promise<void> {
		const { claims, questions } = await readAll();
		const fresh = new Set([...added, ...matched]);
		const paid = claims.flatMap((state) =>
			state.parts
				.filter(({ payment }) => fresh.has(payment.id))
				.map(({ amount }) => ({ state, amount })),
		);
		const asked = questions.filter(({ payment }) => fresh.has(payment.id));
		if (!paid.length && !asked.length) {
			return;
		}
		const lines = paid.map(({ state, amount }) => {
			const { claim, closed, remaining, personName } = state;
			const rest = closed ? "" : `, ${fmtMoney(remaining)} still open`;
			return `${personName} paid back ${fmtMoney(amount)} for ${claim.description || "an expense"}${rest}.`;
		});
		if (asked.length) {
			lines.push(
				asked.length === 1
					? `Is ${fmtMoney(asked[0].payment.amount)} from ${asked[0].payment.payeeName} a repayment?`
					: `${asked.length} payments may be repayments.`,
			);
		}
		if (toast) {
			void dismissNotification(toast);
		}
		toast = await notify(
			{ type: "message", title: "Reimbursements", message: lines.join(" "), sticky: true },
			{ title: asked.length ? "Review" : "Open", action: open },
		);
	}

	return onImported((result) => {
		check(result).catch((err) => log.warn("failed to check for repayments", err));
	});
}
