<script lang="ts">
  import { app } from '../state/app.svelte';
  import { ui } from '../state/ui.svelte';
  import type { Message, Attachment } from '../api/types';
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  let screen: HTMLDialogElement;
  onMount(() => {
    screen.showModal();
    const marker = crypto.randomUUID();
    history.pushState({ ...history.state, comsysViewer: marker }, '');
    const back = () => ui.close();
    window.addEventListener('popstate', back);
    return () => {
      window.removeEventListener('popstate', back);
      if (history.state?.comsysViewer === marker) history.back();
    };
  });
  import VideoPlayer from './VideoPlayer.svelte';

  let { message, attachment }: { message: Message; attachment: Attachment } = $props();
  let url = $state('');
  let failed = $state(false);
  let reload = $state(0);
  let zoom = $state(1);
  const video = $derived(attachment.mime.startsWith('video/'));
  $effect(() => {
    void reload;
    let mounted = true;
    failed = false;
    url = '';
    zoom = 1;
    void app.mediaUrl(message, attachment).then((value) => {
      if (mounted) url = value;
    }).catch(() => { if (mounted) failed = true; });
    return () => { mounted = false; };
  });
</script>

<dialog bind:this={screen} aria-label={video ? 'Видео' : 'Фото'} oncancel={(event) => { event.preventDefault(); ui.close(); }}>
  <header><button type="button" class="icon-btn" aria-label="Закрыть вложение" onclick={() => ui.close()}><Icon name="back" /></button>
    <span>{app.nameOf(message.author_id, message.group_id)}</span>
  </header>
  <div class="viewer">
    {#if failed}
      <p>Не удалось открыть вложение</p>
      <button class="btn ghost" type="button" onclick={() => { reload++; }}>Повторить</button>
    {:else if url && video}
      <VideoPlayer src={url} onerror={() => { failed = true; }} />
    {:else if url}
      <div class="photo" class:zoomed={zoom > 1}>
        <img src={url} alt="Фото из чата" style:width={zoom * 100 + '%'} style:height={zoom * 100 + '%'}
          onerror={() => { failed = true; }} />
      </div>
    {:else}
      <p class="muted" role="status">Загрузка…</p>
    {/if}
  </div>
  {#if url && !video && !failed}
    <div class="zoom-controls" role="group" aria-label="Масштаб фото">
      <button type="button" class="icon-btn" aria-label="Уменьшить фото" disabled={zoom <= 1} onclick={() => { zoom -= .5; }}>−</button>
      <button type="button" class="btn ghost" aria-label="Сбросить масштаб" onclick={() => { zoom = 1; }}>{zoom * 100}%</button>
      <button type="button" class="icon-btn" aria-label="Увеличить фото" disabled={zoom >= 3} onclick={() => { zoom += .5; }}>+</button>
    </div>
  {/if}
  {#if message.body}<p class="caption">{message.body}</p>{/if}
</dialog>

<style>
  dialog[open] { position: fixed; inset: 0; margin: 0; box-sizing: border-box; width: 100%; height: 100dvh; max-width: none; max-height: none; border: 0; padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom); background: #09090b; color: white; display: flex; flex-direction: column; }
  header { display: flex; align-items: center; gap: 10px; padding: 8px 12px; }
  header button { color: white; }
  .viewer { grid-template-columns: minmax(0, 1fr); flex: 1; display: grid; justify-items: center; gap: 8px; min-height: 0; align-items: center; overflow: hidden; }
  .photo { width: 100%; height: 100%; min-height: 0; overflow: auto; overscroll-behavior: contain; }
  .photo img { display: block; object-fit: contain; }
  .photo.zoomed img { max-width: none; }
  .zoom-controls { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 8px; }
  .zoom-controls .icon-btn { font-size: 22px; }
  .caption { padding: 8px 16px; margin: 0; max-height: 20dvh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
