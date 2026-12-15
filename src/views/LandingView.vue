<script setup lang="ts">
import { ArrowRight, Camera, Check, ChevronDown, FileDown, Share2, TriangleAlert } from '@lucide/vue'
import BrandLogo from '@/components/BrandLogo.vue'
import RedCircle from '@/components/RedCircle.vue'
import HeroLens from '@/components/landing/HeroLens.vue'
import LivePlayground from '@/components/landing/LivePlayground.vue'
import MountainHills from '@/components/landing/MountainHills.vue'

const links = [
  { href: '#etapes', label: 'Comment ça marche' },
  { href: '#essayer', label: 'Essayer' },
  { href: '#faq', label: 'FAQ' },
]
const promises = ['Photo lue sur ton appareil par défaut', 'Gratuit et sans compte', 'Tu vérifies avant le calcul']
const readsWell = ['Un bulletin imprimé, net', 'Une photo prise bien à plat, en pleine lumière', 'Un tableau cadré de près, sans ombre']
const readsBadly = ['Les notes écrites à la main', 'Une photo floue ou prise de travers', 'Une feuille froissée, tachée ou pliée sur les chiffres']
const faq = [
  { q: 'C’est vraiment gratuit ?', a: 'Oui. Tu n’as rien à payer et aucun compte à créer.' },
  { q: 'Où vont mes photos ?', a: 'Par défaut, nulle part : la lecture se fait dans ton navigateur, sur ton appareil, sans envoi vers un serveur. Si une relecture par IA est proposée sur ce site et que tu appuies sur « Relire avec l’IA », la photo est alors envoyée à un service externe : ce site ne la garde pas, mais le fournisseur la traite selon ses propres règles.' },
  { q: 'Et si mes notes sont sur 10 ou sur 100 ?', a: 'Indique le barème de la matière. NoteSnap ramène chaque note sur 20 avant de calculer : 7/10 compte comme 14/20.' },
  { q: 'Mon bulletin n’a pas de coefficients, ça marche ?', a: 'Oui. Sans aucun coefficient, tu obtiens la moyenne simple. Si seules certaines matières en ont un, les autres comptent avec un coefficient de 1.' },
  { q: 'Est-ce que ça marche hors ligne ?', a: 'Ce n’est pas garanti. La première lecture télécharge plusieurs Mo pour installer l’outil de lecture : fais-la de préférence avec une bonne connexion.' },
  { q: 'La moyenne affichée est-elle officielle ?', a: 'Non. C’est un calcul pour t’aider à te situer. Seul le bulletin remis par ton établissement fait foi.' },
]
</script>

<template>
  <div class="overflow-x-clip">
    <div class="relative isolate flex min-h-svh flex-col overflow-hidden bg-forest-deep text-white">
      <header class="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-4">
        <RouterLink to="/" class="inline-flex min-h-11 items-center" aria-label="NoteSnap, accueil"><BrandLogo light /></RouterLink>
        <nav class="hidden items-center gap-2 md:flex" aria-label="Navigation principale">
          <a v-for="link in links" :key="link.href" :href="link.href" class="inline-flex min-h-11 items-center rounded-lg px-3 text-white/85 hover:bg-white/10 hover:text-white">{{ link.label }}</a>
        </nav>
        <RouterLink to="/app" class="btn border border-white/35 text-white hover:bg-white/10">Ouvrir l’app</RouterLink>
      </header>

      <main class="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-14 px-5 pt-8 pb-44 lg:grid-cols-[1.05fr_1fr] lg:gap-8 lg:pb-48">
        <div class="min-w-0">
          <h1 class="text-[clamp(2.9rem,13vw,4.5rem)] leading-[0.98] font-bold! tracking-tight lg:text-[clamp(4rem,6.2vw,5.75rem)]">
            Une photo. <span class="block text-gold">Ta moyenne.</span> C’est tout.
          </h1>
          <p class="mt-6 max-w-md text-lg leading-relaxed text-white/85">
            Photographie ton bulletin, corrige ce qui doit l’être, et découvre ta moyenne avec les coefficients.
          </p>
          <div class="mt-8 flex flex-col gap-3 sm:flex-row">
            <RouterLink to="/app/scanner" class="btn-gold min-h-14!"><Camera class="size-5" aria-hidden="true" /> Scanner mes notes</RouterLink>
            <a href="#essayer" class="btn min-h-14! border border-white/35 text-white hover:bg-white/10">Essayer sans photo</a>
          </div>
          <ul class="mt-8 space-y-2 text-white/90">
            <li v-for="promise in promises" :key="promise" class="flex items-center gap-2.5"><Check class="size-5 shrink-0 text-gold" aria-hidden="true" />{{ promise }}</li>
          </ul>
        </div>
        <HeroLens class="min-w-0" />
      </main>
      <MountainHills />
    </div>

    <section id="etapes" class="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 lg:py-28">
      <h2 class="max-w-2xl text-4xl sm:text-5xl">Du papier à ta moyenne, en quatre gestes.</h2>
      <ol class="mt-14 space-y-16 lg:space-y-6">
        <li class="step">
          <div><h3 class="text-3xl">1. Photo</h3><p class="step-text">Pose ton bulletin à plat et cadre le tableau des notes. Tu peux aussi choisir une image déjà dans ton téléphone.</p></div>
          <div class="relative mx-auto h-64 w-full max-w-sm overflow-hidden rounded-3xl bg-[#101512] p-8" aria-hidden="true">
            <div class="mx-auto h-36 w-48 -rotate-3 bg-[#fbf6e8] p-4">
              <div class="h-2.5 w-24 bg-[#1d2922]/70" />
              <div v-for="n in 4" :key="n" class="mt-3 flex justify-between border-b border-[#1d2922]/25 pb-1.5"><i class="h-2 w-20 bg-[#1d2922]/45" /><i class="h-2 w-6 bg-[#1d2922]/70" /></div>
            </div>
            <div class="absolute inset-x-12 top-5 h-44 rounded-xl border-2 border-dashed border-gold" />
            <div class="absolute bottom-3 left-1/2 size-11 -translate-x-1/2 rounded-full border-4 border-[#101512] bg-white ring-2 ring-white" />
          </div>
        </li>
        <li class="step step-right">
          <div><h3 class="text-3xl">2. Lecture</h3><p class="step-text">Ton navigateur repère les matières, les notes et les coefficients. Par défaut, rien ne quitte ton appareil.</p></div>
          <div class="relative mx-auto w-full max-w-sm overflow-hidden rounded-sm bg-[#fbf6e8] px-5 py-4 text-[#1d2922] shadow-soft" aria-hidden="true">
            <div v-for="line in [['Mathématiques', '16,5', '4'], ['Physique', '15', '3'], ['SVT', '17', '2'], ['Français', '14,5', '4']]" :key="line[0]" class="grid grid-cols-[1fr_4rem_3rem] items-center border-b border-[#1d2922]/20 py-2.5 text-center font-serif">
              <span class="text-left">{{ line[0] }}</span><span class="mx-auto rounded px-2 outline-2 outline-[#0e7a4e]">{{ line[1] }}</span><span class="mx-auto rounded px-2 outline-2 outline-[#0e7a4e]">{{ line[2] }}</span>
            </div>
            <div class="scan" />
          </div>
        </li>
        <li class="step">
          <div><h3 class="text-3xl">3. Vérification</h3><p class="step-text">Tout reste modifiable. Si une valeur semble fausse, elle est signalée et tu la corriges d’un geste.</p></div>
          <div class="card mx-auto w-full max-w-sm p-4" aria-hidden="true">
            <div class="flex items-center justify-between rounded-lg bg-soft px-3 py-3"><span>Physique</span><b>15</b></div>
            <div class="mt-2 rounded-lg border-2 border-gold bg-warnbg px-3 py-3">
              <div class="flex items-center justify-between"><span>Français</span><span><s class="mr-3 text-muted">145</s><b>14,5</b></span></div>
              <p class="mt-2 flex items-center gap-2 text-sm text-warn"><TriangleAlert class="size-4 shrink-0" />La note dépassait le barème (20)</p>
            </div>
            <div class="mt-2 flex items-center justify-between rounded-lg bg-soft px-3 py-3"><span>Anglais</span><b>17</b></div>
          </div>
        </li>
        <li class="step step-right">
          <div><h3 class="text-3xl">4. Résultat</h3><p class="step-text">Ta moyenne pondérée, entourée comme sur une copie, avec le détail du calcul.</p></div>
          <div class="mx-auto w-full max-w-sm rounded-3xl bg-forest px-6 py-9 text-center text-white" style="--c-pen: #ff7a6e" aria-hidden="true">
            <p class="text-white/85">Moyenne générale</p>
            <p class="mt-2 font-display text-7xl font-semibold"><RedCircle>15,80</RedCircle></p>
            <p class="mt-5 text-sm text-white/85">237 points ÷ 15 coefficients</p>
          </div>
        </li>
      </ol>
    </section>

    <section id="essayer" class="scroll-mt-4 bg-soft py-20 lg:py-28">
      <div class="mx-auto max-w-6xl px-4 sm:px-5">
        <h2 class="text-4xl sm:text-5xl">Change une note. Regarde.</h2>
        <p class="mt-4 mb-10 max-w-xl text-lg text-muted">C’est le vrai calcul de l’app. Remplace l’exemple par tes matières et vois laquelle pèse le plus.</p>
        <LivePlayground />
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-5 py-20 lg:py-28">
      <h2 class="max-w-2xl text-4xl sm:text-5xl">Fait pour que tu puisses faire confiance au chiffre.</h2>
      <div class="mt-12 grid gap-x-12 gap-y-12 lg:grid-cols-[1.4fr_1fr]">
        <div class="rounded-3xl bg-mint p-6 sm:p-10 lg:row-span-3">
          <p class="font-display text-[clamp(1.9rem,8vw,3.75rem)] leading-tight font-semibold whitespace-nowrap tabular-nums" aria-hidden="true">14,5 × 4 = <span class="text-accent">58</span></p>
          <h3 class="mt-8 text-2xl">Les totaux du bulletin servent de preuve</h3>
          <p class="mt-3 max-w-lg text-lg leading-relaxed text-muted">Quand ton bulletin affiche un total par matière, NoteSnap le recoupe avec la note et le coefficient. Si ça ne colle pas, tu sais où regarder.</p>
        </div>
        <div><h3 class="text-2xl">La photo à côté du tableau</h3><p class="mt-2 leading-relaxed text-muted">Compare ligne par ligne sans jongler entre deux écrans.</p></div>
        <div>
          <h3 class="text-2xl">Un PDF à garder ou à envoyer</h3><p class="mt-2 leading-relaxed text-muted">Exporte ton résultat, ou partage-le avec tes parents.</p>
          <p class="mt-3 flex gap-4 text-accent" aria-hidden="true"><FileDown class="size-6" /><Share2 class="size-6" /></p>
        </div>
        <div><h3 class="text-2xl">Un historique qui t’appartient</h3><p class="mt-2 leading-relaxed text-muted">Tes analyses sont enregistrées sur ton appareil. Si tu effaces les données du navigateur, elles disparaissent aussi.</p></div>
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-5 pb-20 lg:pb-28">
      <h2 class="text-4xl sm:text-5xl">Autant te le dire avant.</h2>
      <div class="mt-10 grid border-y border-line md:grid-cols-2">
        <div class="py-8 md:pr-10">
          <h3 class="text-2xl text-accent">Ce qu’il lit bien</h3>
          <ul class="mt-5 space-y-4 text-lg"><li v-for="item in readsWell" :key="item" class="flex gap-3"><Check class="mt-1 size-5 shrink-0 text-accent" aria-hidden="true" />{{ item }}</li></ul>
        </div>
        <div class="border-t border-line py-8 md:border-t-0 md:border-l md:pl-10">
          <h3 class="text-2xl text-pen">Ce qu’il lit mal</h3>
          <ul class="mt-5 space-y-4 text-lg"><li v-for="item in readsBadly" :key="item" class="flex gap-3"><TriangleAlert class="mt-1 size-5 shrink-0 text-pen" aria-hidden="true" />{{ item }}</li></ul>
        </div>
      </div>
      <p class="mt-6 max-w-2xl text-lg text-muted">Dans ces cas-là, corrige le tableau ou saisis tes notes à la main : le calcul est le même.</p>
    </section>

    <section id="faq" class="mx-auto grid max-w-6xl scroll-mt-6 gap-8 px-5 pb-24 lg:grid-cols-[1fr_1.7fr]">
      <h2 class="text-4xl sm:text-5xl">Tes questions</h2>
      <div class="border-t border-line">
        <details v-for="item in faq" :key="item.q" class="group border-b border-line">
          <summary class="flex min-h-16 list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
            {{ item.q }}<ChevronDown class="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <p class="max-w-2xl pb-6 leading-relaxed text-muted">{{ item.a }}</p>
        </details>
      </div>
    </section>

    <section class="bg-forest-deep px-5 pt-24 pb-20 text-center text-white">
      <h2 class="mx-auto max-w-3xl text-5xl sm:text-7xl">Ton bulletin est là. <span class="text-gold">Sors ton téléphone.</span></h2>
      <RouterLink to="/app/scanner" class="btn-gold mt-10 min-h-14!">Scanner mes notes <ArrowRight class="size-5" aria-hidden="true" /></RouterLink>
    </section>
    <footer class="bg-forest-deep px-5 pb-8 text-white">
      <div class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 border-t border-white/15 pt-6 sm:flex-row">
        <BrandLogo light />
        <p class="text-center text-sm text-white/80">Calcul indicatif. Seul ton bulletin fait foi.</p>
        <nav class="flex" aria-label="Pied de page">
          <a href="#faq" class="inline-flex min-h-11 items-center px-3 text-sm text-white/85 hover:text-white">FAQ</a>
          <RouterLink to="/app" class="inline-flex min-h-11 items-center px-3 text-sm text-white/85 hover:text-white">Ouvrir l’app</RouterLink>
        </nav>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.step { display: grid; gap: 2rem; align-items: center; }
.step-text { margin-top: 0.75rem; max-width: 26rem; font-size: 1.125rem; line-height: 1.6; color: var(--c-muted); }
@media (min-width: 1024px) {
  .step { grid-template-columns: 1fr 1fr; width: 82%; }
  .step-right { margin-left: auto; }
}
.scan { position: absolute; inset-inline: 0; top: 0; height: 100%; border-top: 3px solid #f5c542; animation: scan 3.5s ease-in-out infinite alternate; }
@keyframes scan { from { transform: translateY(4%); } to { transform: translateY(96%); } }
</style>
