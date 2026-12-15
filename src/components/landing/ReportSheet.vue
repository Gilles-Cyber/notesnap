<!-- Le même bulletin en deux rendus (papier / numérique) : géométrie en em strictement identique. -->
<script setup lang="ts">
import RedCircle from '@/components/RedCircle.vue'

defineProps<{ digital?: boolean; circled?: boolean }>()

const rows = [
  { name: 'Mathématiques', grade: '16,5', coefficient: '4', total: '66' },
  { name: 'Physique', grade: '15', coefficient: '3', total: '45' },
  { name: 'SVT', grade: '17', coefficient: '2', total: '34' },
  { name: 'Français', grade: '14,5', coefficient: '4', total: '58' },
  { name: 'Anglais', grade: '17', coefficient: '2', total: '34' },
]
</script>

<template>
  <div class="sheet" :class="digital ? 'digital' : 'paper'">
    <div class="head">
      <span class="title">Bulletin de notes</span>
      <span class="tag">Exemple</span>
    </div>
    <div class="sub">{{ digital ? 'Notes détectées' : '1er trimestre' }}</div>
    <div class="row labels"><span>Matière</span><span>Note</span><span>Coef.</span><span>Total</span></div>
    <div v-for="row in rows" :key="row.name" class="row line">
      <span>{{ row.name }}</span>
      <span><b class="value">{{ row.grade }}</b></span>
      <span><b class="value">{{ row.coefficient }}</b></span>
      <span>{{ row.total }}</span>
    </div>
    <div class="row totals"><span>Totaux</span><span /><span>15</span><span>237</span></div>
    <div class="mean">
      <span>Moyenne</span>
      <span class="mean-value">
        <RedCircle v-if="circled">15,80</RedCircle>
        <span v-else class="inline-block px-[0.45em] py-[0.18em]">15,80</span>
      </span>
    </div>
  </div>
</template>

<style scoped>
.sheet { --c-pen: #d2352b; position: absolute; top: 0; left: 0; width: 22em; height: 29em; padding: 1.5em 1.4em 0; line-height: 1.2; color: #1d2922; user-select: none; }
.paper { background: linear-gradient(101deg, transparent 49.6%, rgb(90 70 30 / 0.13) 50%, transparent 51.5%), linear-gradient(176deg, #fffdf5, #f1ead8); font-family: Georgia, 'Times New Roman', serif; box-shadow: 0 2.5em 4em -1em rgb(0 0 0 / 0.55), 0 0.2em 0.4em rgb(0 0 0 / 0.3); border-radius: 0.15em; }
.digital { background: #fff; font-family: var(--font-sans, 'Figtree Variable', system-ui, sans-serif); }
.head { display: flex; align-items: center; justify-content: space-between; height: 2em; }
.title { font-size: 1.25em; font-weight: 700; white-space: nowrap; }
.tag { border: 1px solid currentcolor; border-radius: 0.3em; padding: 0.15em 0.5em; font-size: 0.88em; color: #5b675f; }
.sub { height: 2.1em; font-size: 0.95em; color: #5b675f; }
.digital .sub { color: #0e7a4e; font-weight: 600; }
.row { display: grid; grid-template-columns: 1fr 3.7em 3em 3em; align-items: center; height: 2.6em; margin: 0 -0.5em; padding: 0 0.5em; }
.row > span:not(:first-child) { text-align: center; }
.labels { height: 2.2em; color: #5b675f; }
.labels > span { font-size: 0.88em; }
.paper .line, .paper .labels { border-bottom: 1px solid rgb(29 41 34 / 0.35); }
.digital .line { background: linear-gradient(#dcf3e6, #dcf3e6) 0 50% / 100% 2.25em no-repeat; border-bottom: 1px solid transparent; }
.digital .labels { border-bottom: 1px solid transparent; }
.value { display: inline-block; min-width: 2.6em; padding: 0.2em 0; font-weight: 400; }
.digital .value { border-radius: 0.35em; background: #fff; font-weight: 700; color: #0b5c3b; box-shadow: 0 0 0 1px #0e7a4e; min-width: 2.4em; }
.totals { font-weight: 700; }
.mean { display: flex; align-items: center; justify-content: space-between; margin-top: 0.5em; height: 5em; font-size: 1em; font-weight: 700; }
.mean-value { font-family: var(--font-display, 'Gabarito Variable', system-ui, sans-serif); font-size: 2.1em; line-height: 1.1; white-space: nowrap; }
</style>
