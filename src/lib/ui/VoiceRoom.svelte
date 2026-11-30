<script lang="ts">
  import type { Channel } from '../api';
  import { app } from '../state/app.svelte';
  import { calls } from '../state/calls.svelte';
  import CallScreens from './CallScreens.svelte';
  import Icon from './Icon.svelte';

  let { channel }: { channel: Channel } = $props();
  const joined = $derived(calls.room?.id === channel.id);
  const sharing = $derived(!!calls.localScreen || Object.entries(calls.participants).some(([id, person]) => person.sharing && !!calls.remote[id]?.video));
</script>

<section class="room">
  <header>
    <button type="button" class="icon-btn back" aria-label="Назад" onclick={() => app.mobilePane = 'list'}><Icon name="back" /></button>
    <span class="symbol"><Icon name="volume" size={20} /></span>
    <div>
      <b>{channel.name}</b>
      <span class="muted">{app.groupTitle(app.currentGroup)}</span>
    </div>
  </header>
  <div class="stage scroll">
    {#if joined && sharing}
      <CallScreens />
    {:else}
      <div class="center">
        <span class="symbol large"><Icon name="volume" size={26} /></span>
        {#if joined}
          <b>{calls.status === 'connecting' ? 'Подключение…' : 'Ты в голосовом канале'}</b>
          {#if calls.status === 'connected' && calls.canShare}
            <button type="button" class="btn ghost" disabled={calls.capturing} onclick={() => calls.shareScreen()}><Icon name="screen" size={18} /> Показать экран</button>
          {/if}
        {:else if !calls.available}
          <b>Голосовая связь недоступна в этом клиенте</b>
        {:else}
          <button type="button" class="btn" disabled={!app.online} onclick={() => app.meId && calls.join(channel, app.meId)}>Присоединиться</button>
        {/if}
      </div>
    {/if}
  </div>
</section>

<style>
  .room { display: flex; flex-direction: column; height: 100%; }
  header { display: flex; align-items: center; gap: 10px; min-height: 60px; padding: calc(10px + env(safe-area-inset-top)) 14px 10px; background: var(--bg); border-bottom: 1px solid var(--border); }
  header div { display: grid; min-width: 0; }
  header b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  header .muted { font-size: 12px; }
  .symbol { display: grid; place-items: center; width: 36px; height: 36px; background: var(--accent-soft); color: var(--accent); border-radius: 12px; flex: none; }
  .symbol.large { width: 58px; height: 58px; border-radius: 18px; }
  .stage { flex: 1; min-height: 0; margin: 14px; padding: 12px; background: var(--bg-sunken); border-radius: 16px; }
  .center { height: 100%; min-height: 128px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; text-align: center; }
  .back { display: none; }
  @media (max-width: 760px) { .back { display: inline-grid; } .stage { margin: 8px; } }
</style>
