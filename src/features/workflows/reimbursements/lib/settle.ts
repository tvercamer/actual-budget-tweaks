import type { Claim, ReimbursementData } from "./records";

/** Money that came in. */
export interface Payment {
	id: string;
	date: string;
	/** In minor units, above zero. */
	amount: number;
	payeeId: string | null;
	payeeName: string;
	/** It's in one of the income categories, such as a salary. */
	income: boolean;
}

export interface Payee {
	id: string;
	name: string;
}

/** What a payment paid back of a claim. */
export interface Part {
	payment: Payment;
	amount: number;
}

export interface ClaimState {
	claim: Claim;
	/** Who owes it: a payee's id, the same one for payees that count as one person. */
	person: string;
	personName: string;
	/** Their payee was merged or deleted, so payments can't be recognized. */
	lost: boolean;
	parts: Part[];
	/** Still to be paid back; nothing once it's marked as settled. */
	remaining: number;
	/** The day it was paid back or marked as settled; empty while it's open. */
	closed: string;
}

/** A payment that may be a repayment, but not surely enough to count it. */
export interface Question {
	payment: Payment;
	claims: ClaimState[];
	/** `more`: it's more than they owe. `payee`: the amount fits, but it's from someone else. */
	reason: "more" | "payee";
}

export interface Settlement {
	claims: ClaimState[];
	questions: Question[];
	/** What's left of each payment after what it paid back. */
	unused: Map<string, number>;
}

/** Someone rounding up still settles what they owe; anything above this is asked about. */
const ROUNDING = 0.1;
/** How long after an expense a payment by another payee is still taken for its repayment. */
const GUESS_DAYS = 90;
/** Trying every combination of more claims than this takes too long. */
const MAX_COMBINED = 12;

const sum = (states: ClaimState[]): number =>
	states.reduce((total, { remaining }) => total + remaining, 0);

function byPerson(states: ClaimState[]): Map<string, ClaimState[]> {
	const people = new Map<string, ClaimState[]>();
	for (const state of states) {
		people.set(state.person, [...(people.get(state.person) ?? []), state]);
	}
	return people;
}

/** The payee this one counts as, or itself. */
export function personOf(id: string, aliases: Record<string, string>): string {
	const seen = new Set<string>();
	while (aliases[id] && !seen.has(id)) {
		seen.add(id);
		id = aliases[id];
	}
	return id;
}

const daysBetween = (from: string, to: string): number =>
	(Date.parse(to) - Date.parse(from)) / 86_400_000;

/** The oldest claims that add up to exactly this amount, or null. */
function exactly(amount: number, states: ClaimState[]): ClaimState[] | null {
	const single = states.find(({ remaining }) => remaining === amount);
	if (single) {
		return [single];
	}
	if (sum(states) === amount) {
		return states;
	}
	if (states.length > MAX_COMBINED) {
		return null;
	}
	const search = (left: number, from: number): ClaimState[] | null => {
		for (let i = from; i < states.length; i++) {
			const rest = left - states[i].remaining;
			if (rest === 0) {
				return [states[i]];
			}
			const more = rest > 0 ? search(rest, i + 1) : null;
			if (more) {
				return [states[i], ...more];
			}
		}
		return null;
	};
	return search(amount, 0);
}

/**
 * Works out which claims the payments paid back. It's calculated each time rather than saved, so a
 * payment that's deleted or changed opens its claim again, and every device gets the same answer.
 */
export function settle(
	{ claims, payments: decisions, aliases }: ReimbursementData,
	payments: Payment[],
	payees: Payee[],
): Settlement {
	const names = new Map(payees.map(({ id, name }) => [id, name]));
	const byName = new Map(payees.map(({ id, name }) => [name.trim().toLowerCase(), id]));
	const person = (id: string) => personOf(id, aliases);
	// A merged payee is gone, but one that counts as it says who that person is now.
	const alive = new Map(payees.map(({ id }) => [person(id), id]));

	const states = claims.map((claim): ClaimState => {
		let id = person(claim.payeeId);
		if (!alive.has(id)) {
			const same = byName.get(claim.name.trim().toLowerCase());
			id = same ? person(same) : id;
		}
		const payee = names.has(id) ? id : alive.get(id);
		return {
			claim,
			person: id,
			personName: (payee && names.get(payee)) || claim.name || "Unknown payee",
			lost: !payee,
			parts: [],
			remaining: claim.amount,
			closed: "",
		};
	});
	const byId = new Map(states.map((state) => [state.claim.id, state]));
	const unused = new Map(payments.map(({ id, amount }) => [id, amount]));

	const pay = (payment: Payment, to: ClaimState[]) => {
		let left = unused.get(payment.id) ?? 0;
		for (const state of to) {
			const amount = Math.min(left, state.remaining);
			if (amount > 0) {
				state.parts.push({ payment, amount });
				state.remaining -= amount;
				left -= amount;
			}
		}
		unused.set(payment.id, left);
	};

	const ordered = [...payments].sort(
		(a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
	);

	// What the user said goes first, so nothing else takes its place.
	const undecided = ordered.filter((payment) => {
		const decided = decisions[payment.id];
		const chosen = (decided ?? []).flatMap((id) => byId.get(id) ?? []);
		pay(payment, chosen);
		// One whose claims were all deleted since is open to be recognized again.
		return !decided || (decided.length > 0 && !chosen.length);
	});

	const more: Question[] = [];
	const strangers: Payment[] = [];
	for (const payment of undecided) {
		const from = payment.payeeId ? person(payment.payeeId) : null;
		const owed = states.filter(
			(state) =>
				state.person === from &&
				state.remaining > 0 &&
				state.claim.date <= payment.date &&
				(!state.claim.settled || payment.date <= state.claim.settled),
		);
		if (!owed.length) {
			strangers.push(payment);
			continue;
		}
		const total = sum(owed);
		const fits = exactly(payment.amount, owed);
		if (fits) {
			pay(payment, fits);
		} else if (!payment.income && payment.amount <= total * (1 + ROUNDING)) {
			// Part of it, or a little more: the oldest first.
			pay(payment, owed);
		} else {
			// An employer pays a salary too, so this isn't surely a repayment.
			more.push({ payment, claims: owed, reason: "more" });
		}
	}

	for (const state of states) {
		const { claim, parts } = state;
		if (state.remaining === 0) {
			state.closed =
				parts
					.map(({ payment }) => payment.date)
					.sort()
					.at(-1) ?? claim.date;
		} else if (claim.settled) {
			state.closed = claim.settled;
			state.remaining = 0;
		}
	}

	const questions = more.flatMap((question) => {
		const open = question.claims.filter(({ closed }) => !closed);
		return open.length ? [{ ...question, claims: open }] : [];
	});
	const people = byPerson(states.filter(({ closed }) => !closed));
	for (const payment of strangers) {
		if (payment.income) {
			continue;
		}
		for (const open of people.values()) {
			const recent = open.filter(({ claim }) => {
				const days = daysBetween(claim.date, payment.date);
				return days >= 0 && days <= GUESS_DAYS;
			});
			const single = recent.find(({ remaining }) => remaining === payment.amount);
			const fits = single ? [single] : sum(recent) === payment.amount ? recent : [];
			if (fits.length) {
				questions.push({ payment, claims: fits, reason: "payee" });
				break;
			}
		}
	}
	questions.sort((a, b) => b.payment.date.localeCompare(a.payment.date));
	return { claims: states, questions, unused };
}

export interface Person {
	id: string;
	name: string;
	lost: boolean;
	remaining: number;
	claims: ClaimState[];
}

/** Everyone who still owes something, the largest amount first. */
export function openByPerson(states: ClaimState[]): Person[] {
	const people = byPerson(states.filter(({ closed }) => !closed));
	return [...people]
		.map(([id, claims]) => ({
			id,
			name: claims[0].personName,
			lost: claims[0].lost,
			remaining: sum(claims),
			claims,
		}))
		.sort((a, b) => b.remaining - a.remaining || a.name.localeCompare(b.name));
}

/**
 * Splits an amount in equal shares for the others. Cents that don't divide are the user's own when
 * they share in it, and otherwise go to the first ones.
 */
export function splitEqually(total: number, others: number, withMe: boolean): number[] {
	if (!others) {
		return [];
	}
	const share = Math.floor(total / (others + (withMe ? 1 : 0)));
	const spare = withMe ? 0 : total - share * others;
	return Array.from({ length: others }, (_, i) => share + (i < spare ? 1 : 0));
}
