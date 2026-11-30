<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { app } from '../state/app.svelte';
  import { calls } from '../state/calls.svelte';
  import Icon from './Icon.svelte';
  import Avatar from './Avatar.svelte';
  import CallScreens from './CallScreens.svelte';

  const room = $derived(calls.room);
  const group = $derived(app.groups.find((g) => g.id === room?.group_id));
  const people = $derived(Object.entries(calls.participants));
  const mobile = new MediaQuery('(max-width: 760px)');
  const inVoiceView = $derived(room?.kind === 'voice' && app.currentChannel?.id === room.id
    && (app.mobilePane === 'chat' || !mobile.current));
  const hasScreens = $derived(!!calls.localScreen || people.some(([id, person]) => person.sharing && !!calls.remote[id]?.video));
  let expanded = $state(true);

  function media(node: HTMLMediaElement, stream: MediaStream) {
    node.srcObject = stream;
    return {
      update(next: MediaStream) { node.srcObject = next; },
      destroy() { node.srcObject = null; },
    };
  }

  $effect(() => {
    if (room) expanded = true;
  });
</script>

{#if calls.invite && !room}
  {@const invite = calls.invite}
  <section class="call-bar" aria-label="Входящий звонок">
    <span class="symbol"><Icon name="phone" /></span>
    <div class="identity" aria-live="polite">
      <b>{app.nameOf(invite.userId, invite.room.group_id)}</b>
      <span class="muted">Входящий звонок</span>
    </div>
    <button type="button" class="btn ghost" onclick={() => calls.decline()}>Отклонить</button>
    <button type="button" class="btn" onclick={() => app.meId && calls.join(invite.room, app.meId)}>Принять</button>
  </section>
{/if}

{#if room}
  {#each people as [id] (id)}
    {@const audio = calls.remote[id]?.audio}
    {#if audio}<audio autoplay use:media={audio}></audio>{/if}
  {/each}
  {#if expanded && hasScreens && !inVoiceView}
    <CallScreens />
  {/if}
  <section class="call-bar" aria-label="Управление звонком">
    <span class="symbol"><Icon name={room.kind === 'voice' ? 'volume' : 'phone'} /></span>
    <div class="identity">
      <b>{group?.kind === 'dm' ? app.groupTitle(group) : room.name}</b>
      <span class="muted" role="status">
        {#if calls.status === 'connecting'}Подключение…
        {:else if !people.length}Ожидание участников
        {:else if people.some(([id]) => calls.remote[id]?.state === 'failed')}Сбой соединения с участником
        {:else if people.some(([id]) => calls.remote[id]?.state !== 'connected')}Подключение участников…
        {:else}В звонке · {people.length + 1}{/if}
      </span>
    </div>
    <div class="people" aria-label="Участники звонка">
      {#each people as [id, person] (id)}
        {@const profile = app.profiles[person.userId]}
        <span title={app.nameOf(person.userId, room.group_id)}>
          <Avatar id={person.userId} name={app.nameOf(person.userId, room.group_id)} url={profile?.avatar_url} crop={profile?.profile?.avatarCrop} size={28} />
        </span>
      {/each}
    </div>
    {#if hasScreens && !inVoiceView}
      <button type="button" class="icon-btn" aria-expanded={expanded} aria-label="Показать или скрыть видео" title="Показать или скрыть видео" onclick={() => expanded = !expanded}><Icon name="screen" size={16} /></button>
    {/if}
    <button type="button" class="icon-btn control" aria-label={calls.muted ? 'Включить микрофон' : 'Выключить микрофон'}
      title={calls.muted ? 'Включить микрофон' : 'Выключить микрофон'} aria-pressed={calls.muted}
      disabled={calls.status !== 'connected'} onclick={() => calls.toggleMute()}><Icon name={calls.muted ? 'micOff' : 'mic'} size={18} /></button>
    <button type="button" class="icon-btn control" aria-label={calls.sharing ? 'Остановить демонстрацию' : 'Показать экран'}
      title={!calls.canShare ? 'Демонстрация недоступна в этом клиенте' : calls.sharing ? 'Остановить демонстрацию' : 'Показать экран'}
      aria-pressed={calls.sharing} disabled={!calls.canShare || calls.capturing || calls.status !== 'connected'}
      onclick={() => calls.shareScreen()}><Icon name={calls.sharing ? 'stop' : 'screen'} size={18} /></button>
    <button type="button" class="icon-btn end" aria-label="Выйти из звонка" title="Выйти из звонка" onclick={() => calls.leave()}><Icon name="x" size={20} /></button>
  </section>
{/if}

{#if calls.error}
  <div class="notice" role="status">
    <span>{calls.error}</span>
    <button type="button" class="icon-btn" aria-label="Закрыть" onclick={() => calls.error = ''}><Icon name="x" size={16} /></button>
  </div>
{/if}

<style>
  .call-bar, .notice { display: flex; align-items: center; gap: 10px; flex: none; background: var(--bg-elev); border-top: 1px solid var(--border); padding: 8px 16px; }
  .call-bar:last-child, .notice { padding-bottom: max(8px, env(safe-area-inset-bottom)); }
  .identity { display: grid; margin-right: auto; min-width: 0; }
  .identity > * { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .identity .muted { font-size: 12px; }
  .symbol { display: grid; place-items: center; width: 36px; height: 36px; flex: none; background: var(--accent-soft); border-radius: 12px; color: var(--accent); }
  .people { display: flex; flex-wrap: wrap; max-width: 32%; gap: 4px; }
  .icon-btn { flex: none; }
  .control { background: var(--bg-hover); }
  .control[aria-pressed="true"] { color: var(--accent); background: var(--accent-soft); }
  .control:disabled { opacity: .45; }
  .end { color: var(--danger); background: color-mix(in srgb, var(--danger) 15%, transparent); }
  .notice { justify-content: space-between; color: var(--danger); }
  @media (max-width: 540px) {
    .people { display: none; }
    .call-bar { gap: 6px; padding-inline: 8px; }
    .btn { padding-inline: 8px; }
  }
</style>
