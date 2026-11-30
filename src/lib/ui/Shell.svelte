<script lang="ts">
  import { onMount } from 'svelte';
  import { calls } from '../state/calls.svelte';
  import { app } from '../state/app.svelte';
  import { ui } from '../state/ui.svelte';
  import Glider from './Glider.svelte';
  import Welcome from './Welcome.svelte';
  import Rail from './Rail.svelte';
  import Sidebar from './Sidebar.svelte';
  import Chat from './Chat.svelte';
  import CallPanel from './CallPanel.svelte';
  import VoiceRoom from './VoiceRoom.svelte';
  import CreateGroup from './CreateGroup.svelte';
  import NewDM from './NewDM.svelte';
  import GroupInfo from './GroupInfo.svelte';
  import Settings from './Settings.svelte';
  import Modal from './Modal.svelte';
  import ProfileCard from './ProfileCard.svelte';
  import ProfileActivity from './ProfileActivity.svelte';
  import MediaViewer from './MediaViewer.svelte';
  import Icon from './Icon.svelte';
  import { presence } from '../state/presence.svelte';
  import { describeError } from '../util/format';

  async function writeTo(userId: string) {
    try {
      await app.openDM(userId);
      ui.close();
    } catch (error) {
      ui.say(describeError(error));
    }
  }

  async function copyUsername(username: string) {
    try {
      await navigator.clipboard.writeText(`@${username}`);
      ui.say('Ник скопирован');
    } catch {
      ui.say('Не удалось скопировать ник');
    }
  }

  onMount(() => presence.track());
  onMount(() => () => {
    calls.leave();
    calls.stopWatchingInvites();
  });
  const dmRooms = $derived(app.channels.filter((c) => c.kind === 'text' && app.groups.some((g) => g.id === c.group_id && g.kind === 'dm')));
  $effect(() => calls.watchInvites(dmRooms, app.meId));
  $effect(() => {
    if (calls.room && !app.channels.some((channel) => channel.id === calls.room?.id)) calls.leave();
  });
</script>

<div class="workspace">
<div class="shell" class:chat-open={app.mobilePane === 'chat'}>
  <div class="nav">
    <Rail />
    <Sidebar />
  </div>
  <main class="main">
    {#if app.currentChannel}
      {#key app.channelId}
        {#if app.currentChannel.kind === 'voice'}<VoiceRoom channel={app.currentChannel} />
        {:else}<Chat />{/if}
      {/key}
    {:else}
      <div class="empty">
        <div class="bubble"><Icon name="chat" size={34} /></div>
        <h2>{app.groupId ? 'Выбери канал' : 'Выбери чат'}</h2>
        <p class="muted">или создай группу для друзей</p>
        <button type="button" class="btn" onclick={() => ui.open({ type: 'create-group' })}><Icon name="plus" size={18} /> Новая группа</button>
      </div>
    {/if}
  </main>
</div>
<CallPanel />
</div>

{#if ui.modal?.type === 'create-group'}<CreateGroup />{/if}
{#if ui.modal?.type === 'new-dm'}<NewDM />{/if}
{#if ui.modal?.type === 'group-info'}<GroupInfo groupId={ui.modal.groupId} />{/if}
{#if ui.modal?.type === 'settings'}<Settings />{/if}
{#if ui.modal?.type === 'media'}<MediaViewer message={ui.modal.message} attachment={ui.modal.attachment} />{/if}
{#if ui.modal?.type === 'profile'}
  {@const person = app.profiles[ui.modal.userId]}
  {#if person}
    <Modal title="Профиль" onclose={() => ui.close()}>
      <ProfileCard {person} />
      <div class="profile-actions">
        {#if person.id !== app.meId}
          <button type="button" class="btn" onclick={() => writeTo(person.id)}><Icon name="chat" size={18} /> Написать</button>
        {/if}
        <button type="button" class="btn ghost" onclick={() => copyUsername(person.username)}><Icon name="copy" size={18} /> Скопировать ник</button>
      </div>
      {#if app.currentChannel?.kind === 'text'}
        {#key `${app.currentChannel.id}:${person.id}`}
          <ProfileActivity channelId={app.currentChannel.id} userId={person.id} />
        {/key}
      {/if}
    </Modal>
  {/if}
{/if}

{#if app.welcomeStep !== null && !ui.modal}<Welcome />{/if}
{#if ui.modal?.type === 'glider'}<Glider seed={ui.modal.seed} target={ui.modal.target} />{/if}
{#if ui.toast}<div class="toast" role="status">{ui.toast}</div>{/if}

<style>
  .workspace { height: 100%; display: flex; flex-direction: column; }
  .shell { flex: 1; min-height: 0; display: flex; overflow: hidden; }
  .nav { display: flex; flex: none; height: 100%; }
  .main { flex: 1; min-width: 0; height: 100%; background: var(--chat-bg); }
  .empty { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; padding: 24px; }
  .empty h2 { margin: 12px 0 0; font-size: 20px; }
  .empty p { margin: 0 0 14px; }
  .bubble { width: 72px; height: 72px; border-radius: 24px; display: grid; place-items: center; background: var(--accent-soft); color: var(--accent); }
  .profile-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .toast {
    position: fixed; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 60;
    background: var(--text); color: var(--bg); padding: 10px 16px; border-radius: 12px; font-weight: 500; box-shadow: var(--shadow);
    animation: rise .2s ease-out; max-width: calc(100% - 32px);
  }
  @keyframes rise { from { opacity: 0; transform: translate(-50%, 10px); } }

  @media (max-width: 760px) {
    .nav { width: 100%; }
    .main { display: none; }
    .shell.chat-open .nav { display: none; }
    .shell.chat-open .main { display: block; }
  }
</style>
