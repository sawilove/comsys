<script lang="ts">
  import { colorFor, initials } from '../util/format';
  import { profileAccent } from '../util/profile';
  import ProfileImage from './ProfileImage.svelte';
  let {
    id,
    name,
    url = null,
    size = 40,
    radius = '50%',
    color,
    crop, frame,
  }: { id: string; name: string; url?: string | null; size?: number; radius?: string; color?: string; crop?: unknown; frame?: string | null } = $props();
</script>

<div class="av" data-frame={frame} style:width={size + 'px'} style:height={size + 'px'} style:border-radius={radius}
  style:background={profileAccent(color) ?? colorFor(id)} style:font-size={size * 0.4 + 'px'}>
  <ProfileImage reference={url} {crop}>
    {#snippet fallback()}{initials(name)}{/snippet}
  </ProfileImage>
</div>

<style>
  [data-frame="halo"] { box-shadow: 0 0 0 2px #cfafff, 0 0 8px #a777ff; }
  [data-frame="orbit"] { outline: 3px dashed #80e5e9; outline-offset: 1px; }
  [data-frame="prism"] { box-shadow: -2px -2px 0 1px #ce9fff, 2px 2px 0 1px #7dedff, 2px -2px 0 1px #ff92d7; }
  .av { position: relative; flex: none; display: grid; place-items: center; color: #fff; font-weight: 700; overflow: hidden; user-select: none; letter-spacing: -.02em; }
</style>
