<script lang="ts">
	import { portfolio } from "../lib/store.svelte";

	/** Chooses whose records the page shows. Nothing to choose until there are people. */
	const { label }: { label: string } = $props();

	const data = $derived(portfolio.data);
</script>

{#if data.owners.length}
	<select class="abt-input" aria-label={label} bind:value={portfolio.view}>
		<option value="all">Everyone</option>
		{#if data.profiles.length}
			<optgroup label="Profiles">
				{#each data.profiles as profile (profile.id)}
					<option value="profile:{profile.id}">{profile.name}</option>
				{/each}
			</optgroup>
		{/if}
		<optgroup label="Owners">
			{#each data.owners as owner (owner.id)}
				<option value="owner:{owner.id}">{owner.name}</option>
			{/each}
		</optgroup>
	</select>
{/if}
