import { fmtMoney } from "@lib/format/currency";
import { numberPrefs } from "@lib/format/number-format.svelte";
import {
	Car,
	CreditCard,
	Heart,
	HeartPulse,
	House,
	Plane,
	Scale,
	Shield,
	Users,
	type LucideIcon,
} from "@lucide/svelte";
import type { Frequency, PolicyKind } from "./types";

export const KINDS: Record<PolicyKind, { label: string; icon: LucideIcon }> = {
	home: { label: "Home", icon: House },
	car: { label: "Car", icon: Car },
	life: { label: "Life", icon: Heart },
	health: { label: "Health", icon: HeartPulse },
	liability: { label: "Family liability", icon: Users },
	travel: { label: "Travel", icon: Plane },
	bank: { label: "Bank or card package", icon: CreditCard },
	legal: { label: "Legal", icon: Scale },
	other: { label: "Other", icon: Shield },
};

export const FREQUENCIES: Record<Frequency, { label: string; per: string }> = {
	yearly: { label: "Every year", per: "a year" },
	halfyearly: { label: "Every 6 months", per: "every 6 months" },
	quarterly: { label: "Every 3 months", per: "every 3 months" },
	monthly: { label: "Every month", per: "a month" },
};

/** A whole-unit amount in the budget's currency, marked when it's an estimate. */
export const fmtPremium = (amount: number, approximate = false): string =>
	`${approximate ? "± " : ""}${fmtMoney(Math.round(amount * numberPrefs.scale))}`;
