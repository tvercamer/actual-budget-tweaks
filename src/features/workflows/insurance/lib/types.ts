export type PolicyKind =
	"home" | "car" | "life" | "health" | "liability" | "travel" | "bank" | "legal" | "other";

export type Frequency = "yearly" | "halfyearly" | "quarterly" | "monthly";

/** One part of what a policy covers. */
export interface Cover {
	title: string;
	text: string;
}

export interface Policy {
	id: string;
	name: string;
	kind: PolicyKind;
	insurer: string;
	number: string;
	/** What or who it insures, in a line. */
	details: string;
	/** People from the list Portfolio keeps its owners in. */
	managerIds: string[];
	/** The budget category it's paid from; nothing is ever written to that category. */
	categoryId: string | null;
	/** Per payment, in whole units of the budget's currency. */
	premium: number;
	/** The premium is an estimate. */
	approximate: boolean;
	frequency: Frequency;
	/** Any date it's paid on, YYYY-MM-DD, that the next one is worked out from; or empty. */
	paymentDate: string;
	/** The condition to know before relying on it. */
	notice: string;
	covered: Cover[];
	examples: string[];
	excluded: string[];
	tips: string[];
	/** How to make a claim, in order. */
	claimSteps: string[];
	/** Milliseconds; policies show in the order they were added. */
	createdAt: number;
}

/** A number or site to have at hand when something happens. */
export interface Contact {
	id: string;
	label: string;
	value: string;
	note: string;
	createdAt: number;
}

export interface Todo {
	id: string;
	text: string;
	done: boolean;
	/** The insurance it's about. */
	policyId: string | null;
	/** When to be reminded of it, YYYY-MM-DD; or empty. */
	due: string;
	createdAt: number;
}

export interface InsuranceData {
	policies: Policy[];
	contacts: Contact[];
	todos: Todo[];
}
