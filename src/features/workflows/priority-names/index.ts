import { defineSetting } from "@features/types";
import { PRIORITY_INPUT } from "@lib/actual-dom";
import { followPriorityNames } from "@lib/actual/templates/priority-names.svelte";
import { watchDom } from "@lib/dom/dom-watcher";
import { type Mounted, mountToNodeWithReturn } from "@lib/dom/svelte";
import PriorityPicker from "./PriorityPicker.svelte";

const ROW = "data-abt-priority-row";

let picker: (Mounted & { input: HTMLInputElement }) | null = null;

function removePicker() {
	picker?.input.parentElement?.parentElement?.removeAttribute(ROW);
	picker?.destroy();
	picker = null;
}

/** Puts the names beside the priority's number in Actual's automations window. */
function sync() {
	const input = document.querySelector<HTMLInputElement>(PRIORITY_INPUT);
	if (picker && picker.input === input && picker.node.isConnected) {
		return;
	}
	removePicker();
	if (input) {
		picker = { ...mountToNodeWithReturn(PriorityPicker, { input }), input };
		picker.node.style.display = "contents";
		input.after(picker.node);
		input.parentElement?.parentElement?.setAttribute(ROW, "");
	}
}

export const priorityNamesSetting = defineSetting({
	type: "checkbox",
	label: "Priority names",
	description:
		"Give priorities a name, such as Health for priority 1, in Insights under Priority plan. Choose them by name when you set a goal.",
	group: "Budget",
	icon: "flag",
	platform: "all",
	writes: "Saves the names in the budget when you change them. Your goals keep their numbers.",
	context: {
		key: "priority-names",
		defaultValue: true,
	},
	// On a phone the number, the names and Delete don't fit on one line.
	css: () => `[${ROW}] { flex-wrap: wrap; }`,
	init: () => {
		const stopNames = followPriorityNames();
		const stopWatching = watchDom(sync);
		return () => {
			stopWatching();
			removePicker();
			stopNames();
		};
	},
});
