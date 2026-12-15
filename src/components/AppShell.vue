<script setup lang="ts">
import { BarChart3, CircleHelp, Download, History, LayoutDashboard, ScanLine, Settings } from '@lucide/vue'
import { useInstall } from '@/composables/useInstall'
import BrandLogo from './BrandLogo.vue'

const { canInstall, install } = useInstall()

const links = [
  { to: '/app', label: 'Accueil', icon: LayoutDashboard, exact: true },
  { to: '/app/historique', label: 'Historique', icon: History },
  { to: '/app/statistiques', label: 'Statistiques', icon: BarChart3 },
  { to: '/app/parametres', label: 'Paramètres', icon: Settings },
  { to: '/app/aide', label: 'Aide', icon: CircleHelp },
]
</script>

<template>
  <div class="min-h-dvh bg-bg lg:grid lg:grid-cols-[17rem_1fr]">
    <aside class="hidden border-r border-line bg-surface lg:block">
      <div class="sticky top-0 flex h-dvh flex-col gap-6 p-4">
        <RouterLink to="/" class="px-2 pt-2" aria-label="NoteSnap, accueil du site"><BrandLogo /></RouterLink>
        <RouterLink to="/app/scanner" class="btn-gold"><ScanLine class="size-5" aria-hidden="true" />Nouvelle analyse</RouterLink>
        <nav aria-label="Navigation principale" class="flex flex-col gap-1">
          <RouterLink
            v-for="link in links" :key="link.to" :to="link.to"
            class="flex min-h-11 items-center gap-3 rounded-xl px-3 text-[0.95rem] font-medium text-muted transition-colors hover:bg-soft hover:text-ink"
            active-class="!bg-mint !text-strong" exact-active-class="!bg-mint !text-strong"
            :class="link.exact ? '' : ''"
          >
            <component :is="link.icon" class="size-5" aria-hidden="true" />{{ link.label }}
          </RouterLink>
        </nav>
        <button v-if="canInstall" type="button" class="btn-outline mt-auto !min-h-11 !text-sm" @click="install"><Download class="size-4" aria-hidden="true" />Installer l’app</button>
        <p class="px-2 text-xs leading-relaxed text-muted" :class="canInstall ? '' : 'mt-auto'">Par défaut, ta photo est lue dans ton navigateur. Tes analyses restent sur cet appareil.</p>
      </div>
    </aside>

    <div class="min-w-0 pb-24 lg:pb-0">
      <header class="flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
        <RouterLink to="/" aria-label="NoteSnap, accueil du site"><BrandLogo /></RouterLink>
        <RouterLink to="/app/scanner" class="btn-gold !min-h-11 !px-4 !text-sm">Scanner</RouterLink>
      </header>
      <div v-if="canInstall" class="flex items-center justify-between gap-3 border-b border-line bg-mint px-4 py-2 text-sm text-strong lg:hidden">
        <span>Garde NoteSnap sur ton écran d’accueil</span>
        <button type="button" class="min-h-11 rounded-lg px-3 font-semibold underline" @click="install">Installer</button>
      </div>
      <main id="contenu" class="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
        <RouterView v-slot="{ Component, route }">
          <component :is="Component" :key="route.fullPath" class="view-in" />
        </RouterView>
      </main>
    </div>

    <nav aria-label="Navigation mobile" class="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
      <RouterLink
        v-for="link in links" :key="link.to" :to="link.to"
        class="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-medium text-muted"
        active-class="!text-strong" exact-active-class="!text-strong"
      >
        <component :is="link.icon" class="size-5" aria-hidden="true" />{{ link.label }}
      </RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.view-in { animation: rise 0.35s var(--ease-out, ease-out) both; }
@keyframes rise { from { opacity: 0; transform: translateY(8px); } }
</style>
