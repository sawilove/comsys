<script lang="ts">
  import { app } from '../state/app.svelte';
  import { calls } from '../state/calls.svelte';

  function media(node: HTMLVideoElement, stream: MediaStream) {
    node.srcObject = stream;
    return {
      update(next: MediaStream) { node.srcObject = next; },
      destroy() { node.srcObject = null; },
    };
  }
</script>

{#snippet screen(stream: MediaStream, title: string)}
  <figure>
    <video controls autoplay muted playsinline use:media={stream}><track kind="captions" /></video>
    <figcaption>{title}</figcaption>
  </figure>
{/snippet}

<div class="screens scroll">
  {#if calls.localScreen}{@render screen(calls.localScreen, 'Твой экран')}{/if}
  {#each Object.entries(calls.participants) as [id, person] (id)}
    {@const video = calls.remote[id]?.video}
    {#if person.sharing && video}
      {@render screen(video, 'Экран · ' + app.nameOf(person.userId, calls.room?.group_id))}
    {/if}
  {/each}
</div>

<style>
  .screens { background: var(--bg-sunken); max-height: 60dvh; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 12px; padding: 12px; border-radius: 14px; }
  figure { display: grid; gap: 4px; margin: 0; min-width: 0; }
  video { width: 100%; max-height: 52dvh; min-height: 96px; object-fit: contain; background: #07070a; border-radius: 10px; }
  figcaption { color: var(--text-muted); font-size: 12px; padding-left: 4px; }
</style>
