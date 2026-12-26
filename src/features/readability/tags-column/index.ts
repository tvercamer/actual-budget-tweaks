import { defineSetting } from "@features/types";
import {
	FOCUS_KEY,
	NOTES_CELL,
	ROW,
	TAGS_CELL,
	TRANSACTION_HEADER,
	TRANSACTION_TABLE,
} from "@lib/actual-dom";
import { createElement } from "@lib/dom/dom";
import { watchElement } from "@lib/dom/dom-watcher";
import { closeTagInput, openTagInput } from "./add-tag";
import TagsColumnPreview from "./Preview.svelte";

/** On the element around the table, its header and its new-transaction form, while they're shown. */
const ROOT_ATTR = "data-abt-tags-table";
/** On a tag in the note, with the space after it: the column shows it instead. */
const MOVED_ATTR = "data-abt-tag-moved";
const LIST_CLASS = "abt-tags-list";
const ROOT = `[${ROOT_ATTR}]`;
/** A tag, and on hover its remove badge; links in a note are plain buttons, without this. */
const TAG_BUTTONS = 'button[data-react-aria-pressable="true"]';
const REMOVE = "[data-tag-remove]";

const CSS = `
	${ROOT} [${MOVED_ATTR}] {
		display: none !important;
	}

	${ROOT} ${TAGS_CELL} {
		flex: 1 1 0;
		min-width: 0;
		cursor: default;
	}

	${ROOT} ${TRANSACTION_HEADER} ${TAGS_CELL} {
		justify-content: center;
		padding-left: 5px;
		overflow: hidden;
		color: var(--color-tableHeaderText);
		font-weight: 300;
		white-space: nowrap;
	}

	.${LIST_CLASS} {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--abt-space-2);
		min-width: 0;
		padding: 0 5px;
		overflow: hidden;
		white-space: nowrap;
	}

	.${LIST_CLASS} > * {
		flex-shrink: 0;
	}

	.abt-tags-input {
		flex: 1 1 60px;
		min-width: 60px;
		padding: 2px 5px;
		border: 1px solid var(--color-formInputBorderSelected);
		border-radius: var(--abt-radius-sm);
		outline: none;
		background: var(--color-formInputBackground);
		color: var(--color-formInputText);
		font: inherit;
	}
`;

let root: HTMLElement | null = null;
let observer: MutationObserver | null = null;
/** What each cell shows, so only a row whose tags changed is drawn again. */
const drawn = new WeakMap<Element, string>();

const buttonsIn = (el: Element) => [...el.querySelectorAll<HTMLButtonElement>(TAG_BUTTONS)];
const notesBeside = (cell: Element) =>
	cell.parentElement?.querySelector<HTMLElement>(`:scope > ${NOTES_CELL}`) ?? null;

/** Actual's own tag with its remove badge, without what tag styling did to it; that's redone. */
function copyTag(button: HTMLButtonElement): HTMLElement {
	const wrapper = button.parentElement;
	const removable = !!wrapper?.querySelector(REMOVE);
	const copy = (removable ? wrapper! : button).cloneNode(true) as HTMLElement;
	const tag = removable ? copy.querySelector<HTMLElement>(TAG_BUTTONS)! : copy;
	tag.textContent = button.textContent;
	tag.removeAttribute("style");
	tag.removeAttribute("data-abt-tag");
	tag.removeAttribute("data-abt-tag-class");
	return copy;
}

function drawTags(cell: HTMLElement, notes: HTMLElement): void {
	// While the note is being edited its tags are only text in the input: keep showing the last ones.
	if (notes.querySelector("input")) {
		return;
	}
	const buttons = buttonsIn(notes);
	const tags = buttons.filter((button) => !button.matches(REMOVE));
	const removable = buttons.length > tags.length;
	for (const tag of tags) {
		// Actual wraps a removable tag once more, for its badge.
		(removable ? tag.parentElement : tag)?.parentElement?.setAttribute(MOVED_ATTR, "");
	}
	const state = JSON.stringify([
		removable,
		notes.firstElementChild?.className,
		tags.map((tag) => [tag.textContent, tag.className]),
	]);
	if (drawn.get(cell) === state) {
		return;
	}
	drawn.set(cell, state);
	const list = cell.firstElementChild as HTMLElement;
	// Actual's text size and colour, which differ for e.g. scheduled transactions.
	list.className = `${notes.firstElementChild?.className ?? ""} ${LIST_CLASS}`;
	list.title = tags.map((tag) => tag.textContent).join(" ");
	list.replaceChildren(...tags.map(copyTag));
}

/** The cell after `notes`, added when it's missing. */
function tagsCell(notes: HTMLElement, content: () => HTMLElement): HTMLElement {
	const existing = notes.parentElement!.querySelector<HTMLElement>(`:scope > ${TAGS_CELL}`);
	const cell = existing ?? createElement("div");
	if (!existing) {
		cell.dataset.testid = "tags";
		cell.append(content());
	}
	if (cell.className !== notes.className) {
		cell.className = notes.className;
	}
	// Actual moves its own cells when its columns are reordered.
	if (notes.nextElementSibling !== cell) {
		notes.after(cell);
	}
	return cell;
}

function sync(): void {
	if (!root) {
		return;
	}
	for (const cell of root.querySelectorAll(TAGS_CELL)) {
		if (!notesBeside(cell)) {
			cell.remove();
		}
	}
	const header = root.querySelector<HTMLElement>(`${TRANSACTION_HEADER} > ${NOTES_CELL}`);
	if (header) {
		tagsCell(header, () => createElement("span", { textContent: "Tags" }));
	}
	for (const notes of root.querySelectorAll<HTMLElement>(`${ROW} > ${NOTES_CELL}`)) {
		drawTags(
			tagsCell(notes, () => createElement("div", { className: LIST_CLASS })),
			notes,
		);
	}
	// Its own changes need no second pass.
	observer?.takeRecords();
}

/** Opens Actual's own editor for the note, which only answers a press and release in one place. */
function editNotes(notes: HTMLElement): void {
	const target = notes.firstElementChild;
	const { left, top } = notes.getBoundingClientRect();
	for (const type of ["mousedown", "mouseup", "click"]) {
		target?.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: left, clientY: top }));
	}
}

function onClick(event: MouseEvent): void {
	const target = event.target as Element;
	const cell = target.closest<HTMLElement>(`${ROW} > ${TAGS_CELL}`);
	const notes = cell && notesBeside(cell);
	if (!cell || !notes || target.closest("input")) {
		return;
	}
	event.stopPropagation();
	const pressed = target.closest<HTMLButtonElement>(TAG_BUTTONS);
	if (pressed) {
		// The hidden original does the work: filter on the tag, or remove it.
		buttonsIn(notes)[buttonsIn(cell).indexOf(pressed)]?.click();
		return;
	}
	const id = cell.closest<HTMLElement>(FOCUS_KEY)?.dataset.focusKey;
	if (id?.startsWith("preview/")) {
		return;
	}
	if (id) {
		openTagInput(cell.firstElementChild as HTMLElement, id);
	} else {
		// A transaction that's still being added has no saved note yet.
		editNotes(notes);
	}
}

function detach(): void {
	observer?.disconnect();
	observer = null;
	closeTagInput();
	root?.removeEventListener("click", onClick);
	root?.removeAttribute(ROOT_ATTR);
	root?.querySelectorAll(TAGS_CELL).forEach((cell) => cell.remove());
	root?.querySelectorAll(`[${MOVED_ATTR}]`).forEach((tag) => tag.removeAttribute(MOVED_ATTR));
	root = null;
}

function attach(): void {
	detach();
	root = document.querySelector(TRANSACTION_TABLE)?.parentElement ?? null;
	if (!root) {
		return;
	}
	root.setAttribute(ROOT_ATTR, "");
	root.addEventListener("click", onClick);
	// Not watchDom, which runs after a paint: rows scrolled into view would jump as theirs is added.
	observer = new MutationObserver(sync);
	observer.observe(root, { childList: true, subtree: true, characterData: true });
	sync();
}

export const tagsColumn = defineSetting({
	type: "checkbox",
	label: "Tags column",
	description: "Shows #tags in a column of their own, beside Notes.",
	group: "Transactions",
	icon: "hash",
	writes: "Adds the tag you type in the column to the transaction's note, or removes one from it.",
	preview: TagsColumnPreview,
	context: {
		key: "tags-column",
		defaultValue: true,
	},
	css: () => CSS,
	init: () => {
		const unwatch = watchElement(TRANSACTION_TABLE, attach);
		return () => {
			unwatch();
			detach();
		};
	},
});
