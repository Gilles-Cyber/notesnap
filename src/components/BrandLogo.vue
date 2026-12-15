<script setup lang="ts">
defineProps<{ light?: boolean; markOnly?: boolean }>()
</script>
<template>
  <span class="inline-flex items-center gap-2 font-display text-xl font-semibold" :class="light ? 'text-white' : 'text-ink'">
    <svg viewBox="0 0 40 40" class="size-9 shrink-0" aria-hidden="true">
      <rect x="4" y="14" width="32" height="23" rx="7" fill="#16A36A" />
      <circle cx="20" cy="26" r="7.5" fill="#fff" /><circle cx="20" cy="26" r="4.5" fill="#123D2A" />
      <circle cx="31" cy="19" r="1.6" fill="#F5C542" />
      <path d="M11 11v4.5c0 1.6 4 3 9 3s9-1.4 9-3V11l-9 4z" fill="#D9A520" />
      <path d="M20 2 2.5 9 20 16l17.5-7z" fill="#F5C542" />
      <path d="M34.5 10.2v6" stroke="#F5C542" stroke-width="1.6" stroke-linecap="round" />
    </svg>
    <span v-if="!markOnly">NoteSnap</span>
  </span>
</template>
