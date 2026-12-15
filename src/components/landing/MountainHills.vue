<!-- Silhouette évoquant le mont Cameroun ; la dernière colline prend la couleur de la page. -->
<template>
  <div class="pointer-events-none absolute inset-x-0 bottom-0 h-[38%] max-h-96 overflow-hidden" aria-hidden="true">
    <svg viewBox="0 0 1440 360" preserveAspectRatio="none" class="size-full">
      <path class="far" fill="#113a28" d="M0 270 150 235 290 205 430 150 560 98 660 62 720 40 765 48 800 36 860 66 960 112 1080 160 1210 205 1330 222 1440 250V400H0Z" />
      <path class="far" fill="none" stroke="#2b6147" stroke-width="2" vector-effect="non-scaling-stroke" d="M430 150 560 98 660 62 720 40 765 48 800 36 860 66 960 112 1080 160" />
      <path class="mid" fill="#17492f" d="M0 250C140 190 250 205 390 236S650 300 820 250 1120 160 1260 196 1390 236 1440 220V400H0Z" />
      <path class="near" fill="#1f5c3d" d="M0 300C170 248 330 262 500 292S850 330 1010 288 1290 236 1440 280V400H0Z" />
      <path fill="var(--c-bg)" d="M0 334C210 300 430 312 660 336S1130 352 1440 316V361H0Z" />
    </svg>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: scroll()) {
    .far, .mid, .near { animation: sink linear both; animation-timeline: scroll(); animation-range: 0 100vh; }
    .far { --sink: 90px; }
    .mid { --sink: 50px; }
    .near { --sink: 22px; }
  }
}
@keyframes sink { to { transform: translateY(var(--sink)); } }
</style>
