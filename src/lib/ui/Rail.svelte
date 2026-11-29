<script lang="ts">
  import { app } from '../state/app.svelte';
  import { ui } from '../state/ui.svelte';
  import Avatar from './Avatar.svelte';
  import Icon from './Icon.svelte';
  let expanded = $state(false);
</script>

<nav class="rail scroll" aria-label="Группы">
  <button type="button" class="item" class:active={app.groupId === null} onclick={() => { expanded = false; app.openGroup(null); }} title="Личные сообщения">
    <span class="pill"></span>
    <span class="home brand"><Icon name="chat" size={24} /></span>
    {#if app.dmUnread}<span class="badge">{app.dmUnread}</span>{/if}
  </button>
  <div class="sep"></div>
  <button type="button" class="item channels" aria-label="Каналы" aria-expanded={expanded} onclick={() => { expanded = !expanded; }}><span class="home"><Icon name="hash" size={24} /></span></button>
  {#if expanded}
    <button class="shade" type="button" aria-label="Закрыть каналы" onclick={() => { expanded = false; }}></button>
    <aside class="drawer" aria-label="Список каналов">
      <h2>Каналы</h2>
      {#each app.realGroups as group (group.id)}
        <b>{group.name}</b>
        {#each app.channelsOf(group.id).filter((channel) => channel.kind === 'text') as channel (channel.id)}
          <button type="button" onclick={() => { expanded = false; void app.openChannel(channel.id); }}><Icon name="hash" size={17} />{channel.name}</button>
        {/each}
        <button type="button" onclick={() => { expanded = false; ui.open({ type: 'group-info', groupId: group.id }); }}>Участники и настройки</button>
      {/each}
      <button type="button" onclick={() => { expanded = false; ui.open({ type: 'create-group' }); }}><Icon name="plus" size={17} /> Создать группу</button>
    </aside>
  {/if}
  <div class="channel-list">
  {#each app.realGroups as g (g.id)}
    {@const n = app.groupUnread(g.id)}
    <button type="button" class="item" class:active={app.groupId === g.id} class:unread={n > 0} onclick={() => { app.openGroup(g.id); expanded = false; }} title={g.name}>
      <span class="pill"></span>
      <Avatar id={g.id} name={g.name ?? '?'} url={g.icon_url} size={46} radius={app.groupId === g.id ? '16px' : '50%'} />
      {#if n}<span class="badge">{n > 99 ? '99+' : n}</span>{/if}
    </button>
  {/each}
  <button type="button" class="item add" onclick={() => ui.open({ type: 'create-group' })} title="Создать группу">
    <span class="home"><Icon name="plus" size={22} /></span>
  </button>
  </div>
  <button type="button" class="item" title="Игры · Glider" aria-label="Игры" onclick={() => ui.open({type: 'glider'})}><span class="home">✦</span></button>
  <div class="grow"></div>
  <button type="button" class="item" onclick={() => ui.open({ type: 'settings' })} title="Настройки">
    {#if app.me}<Avatar id={app.me.id} name={app.me.display_name} url={app.me.avatar_url} crop={app.me.profile?.avatarCrop} size={40} />{/if}
    <span class="dot" class:off={!app.online} title={app.online ? 'В сети' : 'Нет связи'}></span>
  </button>
</nav>

<style>
  .drawer, .shade { display: none; }
  .channels { display: none !important; }
  .channel-list { display: grid; gap: 8px; }
  @media (max-width: 760px) {
    .rail.scroll { padding-top: calc(18px + env(safe-area-inset-top)); }
    .channels { display: grid !important; }
    .channel-list { display: none; }
    .drawer { display: grid; align-content: start; gap: 8px; position: fixed; z-index: 21; left: 72px; top: calc(12px + env(safe-area-inset-top)); bottom: calc(12px + env(safe-area-inset-bottom)); width: min(285px, calc(100vw - 82px)); overflow: auto; padding: 16px; background: var(--bg-elev); border-radius: 14px; box-shadow: var(--shadow); animation: reveal .18s ease-out; }
    .drawer h2 { margin: 0; }
    .drawer b { margin-top: 10px; color: var(--text-muted); }
    .drawer button { display: flex; align-items: center; gap: 8px; text-align: left; min-height: 40px; }
    .shade { display: block; position: fixed; inset: 0; z-index: 20; background: #0006; }
    @keyframes reveal { from { opacity: 0; transform: translateX(-14px); } }
  }
  @media (prefers-reduced-motion: reduce) { .drawer { animation: none; } }
  .rail {
    width: 72px; flex: none; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 8px;
    padding: 12px 0 calc(12px + env(safe-area-inset-bottom)); background: var(--bg-sunken); scrollbar-width: none;
  }
  .item { position: relative; display: grid; place-items: center; width: 72px; }
  .item :global(.av) { transition: border-radius .2s; }
  @media (hover: hover) {
    .item:hover :global(.av) { border-radius: 16px !important; }
    .item:hover .home { border-radius: 16px; background: var(--accent); color: #fff; }
    .add:hover .home { background: var(--success); color: #fff; }
    .item:hover .pill { height: 20px; }
  }
  .home {
    width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center;
    background: var(--bg-elev); color: var(--text-muted); transition: border-radius .2s, background .2s, color .2s;
  }
  .item.active .home { border-radius: 16px; background: var(--accent); color: #fff; }
  .item .home.brand { overflow: hidden; border-radius: 12px; background: none; }
  .item.active .home.brand { outline: 1px solid var(--accent); outline-offset: 2px; }
  .add .home { color: var(--success); }
  .pill {
    position: absolute; left: 0; width: 4px; height: 0; border-radius: 0 4px 4px 0; background: var(--text); transition: height .2s;
  }
  .item.unread .pill { height: 8px; }
  .item.active .pill { height: 36px; }
  .badge { position: absolute; right: 10px; bottom: -2px; border: 3px solid var(--bg-sunken); box-sizing: content-box; }
  .sep { width: 32px; height: 2px; border-radius: 1px; background: var(--border); flex: none; }
  .grow { flex: 1; }
  .dot { position: absolute; right: 14px; bottom: 0; width: 12px; height: 12px; border-radius: 50%; background: var(--success); border: 3px solid var(--bg-sunken); }
  .dot.off { background: var(--text-faint); }
</style>
