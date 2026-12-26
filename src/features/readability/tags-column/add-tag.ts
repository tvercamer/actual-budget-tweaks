import {
	invalidateQueries,
	notify,
	query,
	refetchTransactions,
	send,
} from "@lib/actual/actual-api";
import { createElement } from "@lib/dom/dom";
import { addTags, typedTags } from "./note-tags";

const SUGGESTIONS_ID = "abt-tags-suggestions";

interface Tag {
	tag: string;
	hidden?: boolean;
}

let close: (() => void) | null = null;

export const closeTagInput = (): void => close?.();

async function saveTags(id: string, tags: string[]): Promise<void> {
	// From the budget, not the table: a split's own rows and line breaks are only right there.
	const [transaction] = await query<{ notes: string | null }[]>("transactions", {
		filter: { id },
		select: ["notes"],
		options: { splits: "all" },
	});
	if (!transaction) {
		throw new Error(`No transaction ${id}`);
	}
	const before = transaction.notes ?? "";
	const notes = addTags(before, tags);
	if (notes === before) {
		return;
	}
	const known = new Set((await send<Tag[]>("tags-get")).map(({ tag }) => tag));
	for (const tag of tags.filter((name) => !known.has(name))) {
		await send("tags-create", { tag });
	}
	await send("transactions-batch-update", { updated: [{ id, notes }] });
	invalidateQueries(["tags"]);
	await refetchTransactions().catch(() => false);
}

/** An input after the row's tags. Enter, Tab or a click elsewhere saves; Escape doesn't. */
export function openTagInput(list: HTMLElement, id: string): void {
	closeTagInput();
	const suggestions = createElement("datalist", { id: SUGGESTIONS_ID });
	const input = createElement("input", { className: "abt-tags-input", type: "text" });
	input.setAttribute("list", SUGGESTIONS_ID);
	input.setAttribute("aria-label", "Add a tag");
	input.autocomplete = "off";

	const finish = (save: boolean) => {
		if (!close) {
			return;
		}
		// First, as taking away a focused input blurs it, which would save again.
		close = null;
		const tags = typedTags(input.value);
		input.remove();
		suggestions.remove();
		if (save && tags.length) {
			saveTags(id, tags).catch((error) => {
				console.error("[ABT] Couldn't add the tag", error);
				void notify({ type: "error", message: "The tag couldn't be added." });
			});
		}
	};
	close = () => finish(false);

	input.addEventListener("input", () => {
		// The suggestions are names without their "#", which would match none of them.
		if (input.value.startsWith("#")) {
			input.value = input.value.replace(/^#+/, "");
		}
	});
	input.addEventListener("keydown", (event) => {
		// Actual's table and shortcuts would act on these keys too.
		event.stopPropagation();
		if (event.key === "Enter" || event.key === "Tab") {
			event.preventDefault();
			finish(true);
		} else if (event.key === "Escape") {
			finish(false);
		}
	});
	input.addEventListener("blur", () => finish(true));

	list.append(input, suggestions);
	input.focus();
	void send<Tag[]>("tags-get").then((tags) => {
		suggestions.append(
			...tags
				.filter(({ hidden }) => !hidden)
				.map(({ tag }) => createElement("option", { value: tag })),
		);
	});
}
