<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '../api';
  import { app } from '../state/app.svelte';
  import { ui } from '../state/ui.svelte';
  import { frames, gateCenter, nextGate, steer, type Wallet } from '../glider';
  import Modal from './Modal.svelte';
  import Avatar from './Avatar.svelte';

  let { seed, target }: { seed?: number; target?: number } = $props();
  let wallet = $state<Wallet>();
  let phase = $state<'ready' | 'flying' | 'ended'>('ready');
  let track = $state(0), course = $state(0), y = $state(50), ticks = $state(0), gates = $state(0);
  let preview = $state('halo'), friend = $state(''), error = $state(''), busy = $state(false);
  let shop = $state(false), shared = $state(false);
  let held = false, replay = '', timer = 0, mounted = false;
  let field = $state<HTMLButtonElement>();
  const me = $derived(app.me);
  const selected = $derived(frames.find(f => f.id === preview)!);
  const players = $derived(Object.values(app.profiles).filter(p => p.id !== app.meId));

  async function request(task: () => Promise<void>) {
    if (busy) return;
    busy = true;
    error = '';
    try { await task(); }
    catch (e) { error = e instanceof Error ? e.message : 'Не удалось связаться с сервером'; }
    finally { busy = false; }
  }

  function load() { return request(async () => { wallet = await api.glider('wallet'); }); }
  onMount(() => {
    mounted = true;
    void load();
    return () => { mounted = false; clearInterval(timer); };
  });

  function settle() {
    const run = wallet?.run;
    if (run) void request(async () => { wallet = await api.glider('finish', replay, run); });
  }
  function tick() {
    y = steer(y, held);
    replay += held ? '1' : '0';
    ticks++;
    if (ticks < 16) return;
    const passed = Math.abs(y - gateCenter(course)) <= 16;
    if (passed) gates++;
    if (!passed || gates === 30) {
      clearInterval(timer);
      phase = 'ended';
      settle();
    } else {
      course = nextGate(course);
      ticks = 0;
    }
  }
  function start() {
    void request(async () => {
      track = seed ?? Math.floor(Math.random() * 9973);
      wallet = await api.glider('start', String(track));
      if (!mounted) return;
      course = track; y = 50; ticks = 0; gates = 0; held = false; replay = ''; shared = false;
      phase = 'flying';
      timer = window.setInterval(tick, 100);
      requestAnimationFrame(() => field?.focus());
    });
  }
  function equip(id: string) {
    void request(async () => {
      wallet = await api.glider('equip', id);
      await app.refreshStructure();
    });
  }
  function share() {
    void request(async () => {
      await app.openDM(friend);
      await app.sendText('Glider · Побей мой рекорд: ' + gates + ' арок · Трасса ' + track);
      shared = true;
    });
  }
</script>

<svelte:window onblur={() => { held = false; }} onkeyup={(e) => { if (e.code === 'Space') held = false; }} />
<Modal title="Игры · Glider" width={560} onclose={() => ui.close()}>
  <header><b>✦ {wallet?.balance ?? '…'} Gleams</b><span>Рекорд · {wallet?.best ?? 0}</span></header>
  {#if phase !== 'flying'}
    <nav><button class="btn ghost" aria-pressed={!shop} onclick={() => { shop = false; }}>Полёт</button>
      <button class="btn ghost" aria-pressed={shop} onclick={() => { shop = true; }}>Рамки</button></nav>
  {/if}
  {#if shop && me && wallet}
    <div class="sample">
      <Avatar id={me.id} name={me.display_name} url={me.avatar_url} crop={me.profile.avatarCrop} frame={preview} size={72} />
      <div><Avatar id={me.id} name={me.display_name} url={me.avatar_url} crop={me.profile.avatarCrop} frame={preview} size={32} /><b>{me.display_name}</b></div>
    </div>
    <nav>{#each frames as frame}<button class="btn ghost" aria-pressed={preview===frame.id} onclick={() => { preview = frame.id; }}>{frame.name}</button>{/each}</nav>
    <button class="btn" disabled={busy || me.glider_frame===preview || (!wallet.owned.includes(preview) && wallet.balance < selected.price)} onclick={() => equip(preview)}>
      {me.glider_frame===preview ? 'Надета' : wallet.owned.includes(preview) ? 'Надеть' : 'Купить и надеть · ' + selected.price + ' ✦'}
    </button>
    {#if me.glider_frame}<button class="btn ghost" disabled={busy} onclick={() => equip('')}>Снять рамку</button>{/if}
  {:else}
    {#if target !== undefined}<p>Вызов друга · пройди больше {target} арок на той же трассе.</p>{/if}
    <button type="button" class="sky" bind:this={field} aria-label="Полёт. Удерживай палец или пробел для подъёма"
      onpointerdown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); held = true; }}
      onpointerup={() => { held = false; }} onpointercancel={() => { held = false; }}
      onkeydown={(e) => { if (e.code === 'Space') { e.preventDefault(); held = true; } }}>
      <span class="score">{gates} / 30</span>
      <span class="gate" style:left={(94 - ticks * 5) + '%'} style:top={gateCenter(course) + '%'}></span>
      <span class="plane" style:top={y + '%'}>➤</span>
    </button>
    {#if phase !== 'flying'}
      {#if phase === 'ended' && wallet?.reward != null}<p>Арки · {gates}　 Награда · +{wallet.reward} ✦</p>{/if}
      <p>Удерживай палец или пробел для подъёма, отпусти для снижения. Пролети сквозь светлую часть арки. Два точных попадания подряд дают бонус. Первый завершённый полёт приносит ещё 20 ✦.</p>
      {#if phase === 'ended' && wallet?.reward == null}
        <button class="btn" disabled={busy} onclick={settle}>Получить результат</button>
      {:else}
        <button class="btn" disabled={busy || !wallet} onclick={start}>{phase === 'ended' ? 'Ещё полёт' : 'Начать полёт'}</button>
      {/if}
      {#if phase === 'ended' && wallet?.reward != null && players.length}
        <div class="share"><select class="input" aria-label="Друг для вызова" bind:value={friend}><option value="">Выбери друга</option>{#each players as p}<option value={p.id}>{p.display_name} (@{p.username})</option>{/each}</select>
        <button class="btn ghost" disabled={!friend || busy || shared} onclick={share}>{shared ? 'Отправлено' : 'Бросить вызов'}</button></div>
      {/if}
    {/if}
  {/if}
  {#if error}<p role="alert">{error}</p>{#if !wallet}<button class="btn ghost" onclick={load}>Повторить</button>{/if}{/if}
</Modal>

<style>
  header,nav,.share,.sample,.sample div { display:flex;align-items:center;gap:10px;flex-wrap:wrap; }
  header { justify-content:space-between; } header b { color:var(--accent); }
  nav,.share { margin:12px 0; } [aria-pressed="true"] { outline:2px solid var(--accent); }
  .sample { padding:20px;gap:32px;background:var(--bg-sunken);border-radius:14px; }
  .sky { position:relative;width:100%;height:clamp(160px,32dvh,290px);overflow:hidden;touch-action:none;user-select:none;border-radius:14px;background:radial-gradient(ellipse at 75% 85%,#634b96,transparent 65%),linear-gradient(130deg,#171531,#34345e);color:white; }
  .score { position:absolute;left:14px;top:10px;font-variant-numeric:tabular-nums; }
  .plane { position:absolute;left:14%;transform:translate(-50%,-50%);font-size:30px;color:#d8fdff;text-shadow:0 0 14px #85dbff;transition:top 100ms linear; }
  .gate { position:absolute;height:32%;width:12px;transform:translate(-50%,-50%);border-block:4px solid #f2dcff;background:#ffffff20; }
  .gate::before,.gate::after { content:'';position:absolute;width:100%;height:300px;background:linear-gradient(90deg,#7858a8,#c4acd8);left:0; }
  .gate::before { bottom:100%; } .gate::after { top:100%; }
  p { font-size:14px; } .share select { flex:1;min-width:120px; }
</style>
