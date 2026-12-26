/** The tags in what was typed, with or without a "#"; Actual ends a tag at a space or another "#". */
export const typedTags = (text: string): string[] => [
	...new Set(text.split(/[\s#]+/).filter(Boolean)),
];

/** `notes` with the tags it doesn't have yet at its end. In a note, "##" is no tag. */
export function addTags(notes: string, tags: string[]): string {
	const present = new Set([...notes.matchAll(/(?<!#)#([^#\s]+)/g)].map((match) => match[1]));
	const added = tags.filter((tag) => !present.has(tag)).map((tag) => `#${tag}`);
	return [notes.trimEnd(), ...added].filter(Boolean).join(" ");
}
