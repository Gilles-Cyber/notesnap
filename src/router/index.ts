import { createRouter, createWebHistory } from 'vue-router'
import LandingView from '@/views/LandingView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: (to, _from, saved) =>
    saved ?? (to.hash ? { el: to.hash, behavior: 'smooth' } : { top: 0 }),
  routes: [
    { path: '/', name: 'landing', component: LandingView },
    {
      path: '/app',
      component: () => import('@/components/AppShell.vue'),
      children: [
        { path: '', name: 'dashboard', component: () => import('@/views/DashboardView.vue'), meta: { title: 'Tableau de bord' } },
        { path: 'scanner', name: 'import', component: () => import('@/views/ImportView.vue'), meta: { title: 'Nouvelle analyse' } },
        { path: 'analyse', name: 'scanning', component: () => import('@/views/ScanningView.vue'), meta: { title: 'Lecture en cours' } },
        { path: 'verification', name: 'verify', component: () => import('@/views/VerifyView.vue'), meta: { title: 'Vérification' } },
        { path: 'resultat', name: 'result', component: () => import('@/views/ResultView.vue'), meta: { title: 'Résultat' } },
        { path: 'historique', name: 'history', component: () => import('@/views/HistoryView.vue'), meta: { title: 'Historique' } },
        { path: 'historique/:id', name: 'analysis', component: () => import('@/views/ResultView.vue'), props: true, meta: { title: 'Détail de l’analyse' } },
        { path: 'statistiques', name: 'stats', component: () => import('@/views/StatsView.vue'), meta: { title: 'Statistiques' } },
        { path: 'parametres', name: 'settings', component: () => import('@/views/SettingsView.vue'), meta: { title: 'Paramètres' } },
        { path: 'aide', name: 'help', component: () => import('@/views/HelpView.vue'), meta: { title: 'Aide' } },
      ],
    },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue'), meta: { title: 'Page introuvable' } },
  ],
})
router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · NoteSnap` : 'NoteSnap, ta moyenne en une photo'
})
export default router
