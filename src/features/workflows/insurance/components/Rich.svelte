<script lang="ts">
	import { parts } from "../lib/text";

	/** Text with **bold** words and links. */
	const { text }: { text: string } = $props();
</script>

{#each parts(text) as part, i (i)}{#if part.href}<a
			href={part.href}
			target="_blank"
			rel="noopener noreferrer">{part.text}</a
		>{:else if part.bold}<strong>{part.text}</strong>{:else}{part.text}{/if}{/each}

<style>
	a {
		color: var(--abt-accent-text);
	}
	strong {
		font-weight: 600;
	}
</style>
