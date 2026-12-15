import { defineSetting } from "@features/types";
import Owners from "./components/Owners.svelte";

/** The people Portfolio and Insurance share, edited on the settings page. */
export const ownersSetting = defineSetting({
	type: "custom",
	label: "Owners and profiles",
	description:
		"The people who own investments in Portfolio or manage policies in Insurance, and the groups to view both pages by.",
	writes:
		"Saves owners and profiles in the budget when you add, edit, reorder or delete them. Your accounts and transactions in Actual are never changed.",
	context: {
		key: "owners",
		defaultValue: null,
	},
	bare: true,
	component: Owners,
	init: () => {},
});
