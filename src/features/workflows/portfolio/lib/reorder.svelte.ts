import { createLogger } from "@lib/logger";
import { tick } from "svelte";

const log = createLogger("portfolio");

/** Puts a list's rows in order by dragging their handles, or with the arrow keys. */
export class Reorder {
	dragged = $state<string | null>(null);
	over = $state<{ id: string; after: boolean } | null>(null);
	failed = $state(false);

	constructor(
		private ids: () => string[],
		private onOrder: (ids: string[]) => Promise<void>,
	) {}

	async move(id: string, to: number): Promise<void> {
		const ids = [...this.ids()];
		const from = ids.indexOf(id);
		if (from === to || to < 0 || to >= ids.length) {
			return;
		}
		ids.splice(from, 1);
		ids.splice(to, 0, id);
		this.failed = false;
		try {
			await this.onOrder(ids);
		} catch (err) {
			log.error("failed to save the order", err);
			this.failed = true;
		}
	}

	start(e: DragEvent, id: string): void {
		this.dragged = id;
		const row = (e.currentTarget as HTMLElement).closest("li, tr");
		if (e.dataTransfer) {
			e.dataTransfer.effectAllowed = "move";
			e.dataTransfer.setData("text/plain", id);
			if (row) {
				e.dataTransfer.setDragImage(row, 16, 16);
			}
		}
	}

	dragOver(e: DragEvent, id: string): void {
		if (!this.dragged) {
			return;
		}
		e.preventDefault();
		const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
		this.over = id === this.dragged ? null : { id, after: e.clientY > box.top + box.height / 2 };
	}

	drop(e: DragEvent): void {
		if (!this.dragged) {
			return;
		}
		e.preventDefault();
		const id = this.dragged;
		const target = this.over;
		this.end();
		if (target) {
			const at = this.ids()
				.filter((other) => other !== id)
				.indexOf(target.id);
			void this.move(id, at + (target.after ? 1 : 0));
		}
	}

	end(): void {
		this.dragged = null;
		this.over = null;
	}

	async key(e: KeyboardEvent, id: string): Promise<void> {
		const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
		if (!step) {
			return;
		}
		e.preventDefault();
		const list = (e.currentTarget as HTMLElement).closest("ul, tbody");
		void this.move(id, this.ids().indexOf(id) + step);
		// Moving a row in the page takes the focus off its handle.
		await tick();
		list?.querySelector<HTMLElement>(`[data-handle="${id}"]`)?.focus();
	}
}
