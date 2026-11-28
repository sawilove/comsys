<script lang="ts">
  import Modal from './Modal.svelte';
  import ProfileSettings from './ProfileSettings.svelte';
  import ThemeSettings from './ThemeSettings.svelte';
  import { app } from '../state/app.svelte';
  import { ui } from '../state/ui.svelte';

  const titles = ['Добро пожаловать в COMSYS', 'Выбери свой акцент', 'Каналы группы', 'Найди друзей'];
  const step = $derived(app.welcomeStep ?? 0);
  function next() {
    app.welcomeStep = step + 1 < titles.length ? step + 1 : null;
  }
</script>

<Modal title={titles[step]} onclose={() => { app.welcomeStep = null; }}>
  {#if step === 0}
    <p>Открой редактор профиля и добавь аватар и баннер. Так тебя легче узнать в чате.</p>
    {#if app.me}<ProfileSettings person={app.me} />{/if}
  {:else if step === 1}
    <p>Выбери тему или измени её акцент. Эти настройки доступны и после обучения.</p>
    <ThemeSettings />
  {:else if step === 2}
    <p>В разделе «Каналы» выбери группу. Открой её настройки и добавь текстовый канал. Для первой группы нажми кнопку ниже.</p>
    <button class="btn ghost" onclick={() => ui.open({ type: 'create-group' })}>Создать группу</button>
  {:else}
    <p>Открой «Личные» и нажми «Новый чат». Найди друга по имени или нику и начни переписку. В группе друзей можно добавить через список участников.</p>
    <button class="btn ghost" onclick={() => { app.welcomeStep = null; ui.open({ type: 'new-dm' }); }}>Найти друга</button>
  {/if}
  <footer>
    <button class="btn ghost" onclick={() => { app.welcomeStep = null; }}>Пропустить обучение</button>
    <button class="btn" onclick={next}>{step === titles.length - 1 ? 'Готово' : 'Дальше'}</button>
  </footer>
</Modal>

<style>
  footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-top: 18px; }
</style>
