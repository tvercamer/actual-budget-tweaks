<script lang="ts">
	import { fmtMoney } from "@lib/format/currency";
	import type { Year } from "../lib/repay";

	/** What's paid each year, as capital with the interest on top. */
	const { years, now }: { years: Year[]; now: string } = $props();

	const top = $derived(Math.max(1, ...years.map((year) => year.capital + year.interest)));
	let hovered = $state<string | null>(null);
	// This year when nothing is pointed at, so the figures never leave a gap.
	const at = $derived(
		years.find(({ year }) => year === hovered) ??
			years.find(({ year }) => year === now) ??
			years[0],
	);
	/** Every fifth year, and the ends unless one of those is right beside it. */
	const labelled = (i: number) =>
		i === 0 ||
		i === years.length - 1 ||
		(Number(years[i].year) % 5 === 0 && i > 1 && i < years.length - 2);
</script>

<figure>
	<figcaption>
		<strong>{at.year}</strong>
		<span class="key"
			><span class="swatch" aria-hidden="true"></span>Capital
			<span class="value abt-privacy-number">{fmtMoney(at.capital)}</span></span
		>
		<span class="key"
			><span class="swatch is-interest" aria-hidden="true"></span>Interest
			<span class="value abt-privacy-number">{fmtMoney(at.interest)}</span></span
		>
	</figcaption>
	<ol onpointerleave={() => (hovered = null)}>
		{#each years as year, i (year.year)}
			<li
				class:past={year.year < now}
				class:at={year.year === at.year}
				onpointerenter={() => (hovered = year.year)}
			>
				<!-- The table below has the same figures, so a screen reader isn't read every bar. -->
				<span class="bar" aria-hidden="true">
					<span class="part is-interest" style:height="{(year.interest / top) * 100}%"></span>
					<span class="part" style:height="{(year.capital / top) * 100}%"></span>
				</span>
				<span class="year" aria-hidden="true">{labelled(i) ? year.year : ""}</span>
			</li>
		{/each}
	</ol>
</figure>

<style>
	figure {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-4);
		margin: 0;
		font-size: var(--abt-text-base);
		color: var(--abt-muted);
	}
	figcaption {
		display: flex;
		flex-wrap: wrap;
		gap: var(--abt-space-2) var(--abt-space-5);
	}
	strong,
	.value {
		color: var(--abt-ink);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.key {
		display: inline-flex;
		align-items: center;
		gap: var(--abt-space-2);
	}
	.swatch {
		width: 10px;
		height: 10px;
		border-radius: 2px;
		background: var(--abt-data);
	}
	.is-interest {
		background: var(--color-chartQual3);
	}
	ol {
		display: flex;
		height: 160px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		gap: var(--abt-space-2);
		min-width: 0;
	}
	.bar {
		display: flex;
		flex: 1;
		flex-direction: column;
		justify-content: flex-end;
		gap: var(--abt-space-1);
		width: 70%;
		max-width: 24px;
		min-height: 0;
		border-bottom: 1px solid var(--abt-line);
	}
	.part {
		background: var(--abt-data);
	}
	.part.is-interest {
		border-radius: 3px 3px 0 0;
		background: var(--color-chartQual3);
	}
	.past .part {
		opacity: 0.4;
	}
	.at .part {
		opacity: 1;
	}
	li.at .bar {
		border-bottom-color: var(--abt-ink);
	}
	/* Wider than its bar, so it's centred under it without making it wider. */
	.year {
		display: flex;
		justify-content: center;
		width: 0;
		height: 1lh;
		font-size: var(--abt-text-sm);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	li:first-child .year {
		justify-content: flex-start;
		width: 70%;
	}
	li:last-child .year {
		justify-content: flex-end;
		width: 70%;
	}
</style>
