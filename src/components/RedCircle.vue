<!-- Signature de NoteSnap : la moyenne entourée au stylo rouge, comme sur une copie. -->
<template>
  <span class="relative inline-block px-[0.45em] py-[0.18em]">
    <slot />
    <svg viewBox="0 0 200 90" preserveAspectRatio="none" class="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
      <path pathLength="1" class="pen" d="M152 10C104-3 26 4 9 38c-15 31 44 47 96 45 54-2 92-20 88-46C189 12 120 2 62 13" fill="none" stroke="var(--c-pen)" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke" />
    </svg>
  </span>
</template>
<style scoped>
.pen { stroke-dasharray: 1; animation: draw 0.9s 0.35s var(--ease-out, ease-out) both; }
@keyframes draw { from { stroke-dashoffset: 1; opacity: 0 } 10% { opacity: 1 } to { stroke-dashoffset: 0 } }
</style>
