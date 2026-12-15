import type { Todo } from "./types";

export const isDue = ({ done, due }: Pick<Todo, "done" | "due">, today: string): boolean =>
	!done && !!due && due <= today;

export interface Reminded {
	/** The day it last reminded, YYYY-MM-DD. */
	date: string;
	ids: string[];
}

/** The due items to remind of now: each at most once a day, until it's ticked off or moved. */
export function toRemind(todos: Todo[], today: string, last: Reminded): Todo[] {
	const due = todos.filter((todo) => isDue(todo, today));
	return due.some((todo) => last.date !== today || !last.ids.includes(todo.id)) ? due : [];
}
