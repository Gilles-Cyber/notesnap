<script setup lang="ts">
import RedCircle from '@/components/RedCircle.vue'
</script>

<template>
  <main class="flex min-h-dvh flex-col items-center justify-center px-6 py-12 text-center">
    <p class="font-display text-7xl font-semibold tabular-nums"><RedCircle>404</RedCircle></p>
    <h1 class="mt-8 text-3xl">Cette page n’existe pas</h1>
    <p class="mt-3 max-w-sm text-muted">L’adresse est peut-être incomplète, ou la page a été déplacée.</p>
    <div class="mt-8 flex w-full max-w-sm flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row">
      <RouterLink :to="{ name: 'dashboard' }" class="btn-strong">Ouvrir l’application</RouterLink>
      <RouterLink :to="{ name: 'landing' }" class="btn-outline">Retour à l’accueil</RouterLink>
    </div>
  </main>
</template>
