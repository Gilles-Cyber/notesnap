<script setup lang="ts">
const tips = [
  'Pose le bulletin à plat, sous une lumière régulière et sans ombre.',
  'Cadre tout le tableau, téléphone bien parallèle à la feuille.',
  'Vérifie que les chiffres sont nets avant de valider la photo.',
  'Si la photo est de travers, tourne-la avant de lancer la lecture.',
]
</script>

<template>
  <div class="max-w-2xl space-y-10">
    <header>
      <h1 class="text-3xl">Aide</h1>
      <p class="mt-1 text-muted">L’essentiel pour obtenir une moyenne juste.</p>
    </header>

    <section>
      <h2 class="text-xl">Réussir ta photo</h2>
      <ol class="mt-4 list-decimal space-y-3 pl-6 marker:font-semibold marker:text-accent">
        <li v-for="tip in tips" :key="tip" class="pl-1">{{ tip }}</li>
      </ol>
    </section>

    <section>
      <h2 class="text-xl">Comment ta moyenne est calculée</h2>
      <p class="mt-4 rounded-2xl bg-mint p-5 font-display text-lg font-semibold text-balance">
        Moyenne = somme des (note × coefficient) ÷ somme des coefficients
      </p>
      <ul class="mt-4 list-disc space-y-3 pl-6 marker:text-accent">
        <li>Les notes sont d’abord ramenées sur la même échelle : 7/10 compte comme 14/20.</li>
        <li>Une matière sans note n’est pas comptée. Elle ne vaut pas zéro.</li>
        <li>Un coefficient manquant compte pour 1. Si aucune matière n’a de coefficient, c’est une moyenne simple.</li>
        <li>Le résultat est arrondi au centième, à la fin du calcul seulement.</li>
      </ul>
    </section>

    <section>
      <h2 class="text-xl">Les limites de la lecture</h2>
      <p class="mt-3">
        La lecture automatique peut se tromper, surtout sur une photo floue, un papier froissé ou une écriture à la main. Relis toujours chaque note et chaque coefficient avant de calculer. Tu peux tout corriger, ajouter une ligne ou en supprimer une.
      </p>
      <p class="mt-3">Le bulletin officiel de ton établissement fait toujours foi.</p>
    </section>

    <section>
      <h2 class="text-xl">L’appréciation est indicative</h2>
      <p class="mt-3">« Bien » ou « Passable » te donne un repère selon ta moyenne. Ce n’est pas la décision de ton conseil de classe.</p>
    </section>

    <section class="border-t border-line pt-8">
      <h2 class="text-xl">Confidentialité</h2>
      <p class="mt-3">
        Par défaut, ta photo est traitée dans ton navigateur : elle n’est ni envoyée ni conservée. Elle ne part vers un service d’IA externe que si tu appuies sur « Relire avec l’IA », un bouton proposé seulement quand cette option est activée sur le site.
      </p>
      <p class="mt-3">
        Tes analyses sont enregistrées sur cet appareil seulement. Si tu effaces les données du navigateur, elles disparaissent : pense à
        <RouterLink :to="{ name: 'settings' }" class="font-semibold text-accent underline underline-offset-4">exporter une sauvegarde</RouterLink>.
      </p>
    </section>
  </div>
</template>
