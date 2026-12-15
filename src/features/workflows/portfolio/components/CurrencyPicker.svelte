<script lang="ts">
	import { createLogger } from "@lib/logger";
	import { currencyChoices } from "../lib/format";
	import { baseCurrency, setCurrency } from "../lib/store.svelte";

	/** Only for a portfolio without assets: their exchange rates are saved in this currency. */
	const log = createLogger("portfolio");
	let failed = $state(false);

	async function pick(code: string) {
		failed = false;
		try {
			await setCurrency(code);
		} catch (err) {
			log.error("failed to save the currency", err);
			failed = true;
		}
	}
</script>

<div>
	<label class="abt-repel">
		Portfolio currency
		<select
			class="abt-input"
			value={baseCurrency()}
			onchange={(e) => void pick(e.currentTarget.value)}
		>
			{#each currencyChoices(baseCurrency()) as code (code)}
				<option value={code}>{code}</option>
			{/each}
		</select>
	</label>
	<p>Every total is shown in this currency. It can't change once you've added an asset.</p>
	{#if failed}
		<p class="problem" role="alert">Couldn't save the currency. Try again.</p>
	{/if}
</div>

<style>
	div {
		display: flex;
		flex-direction: column;
		gap: var(--abt-space-2);
	}
	p {
		margin: 0;
		font-size: var(--abt-text-base);
		line-height: 1.5;
		color: var(--abt-muted);
	}
	.problem {
		color: var(--color-errorText);
	}
</style>
