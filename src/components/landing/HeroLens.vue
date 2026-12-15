<!-- Le téléphone agit comme une loupe : papier autour, version numérique à travers l'écran. -->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import ReportSheet from './ReportSheet.vue'

// Dimensions en em, partagées avec le CSS ci-dessous.
const SHEET = { w: 22, h: 29 }
const PHONE = { w: 12.6, h: 18.4, bezel: 0.5 }
const START = { x: 1, y: -7 }
const FINAL = { x: 10.6, y: 11.6 }
const INTRO_MS = 2300

const stage = useTemplateRef<HTMLElement>('stage')
const plane = useTemplateRef<HTMLElement>('plane')
const phone = useTemplateRef<HTMLElement>('phone')
const lens = useTemplateRef<HTMLElement>('lens')
const arrived = ref(false)

const pos = { ...START }
const target = { ...FINAL }
let em = 14
let frame = 0
let last = 0
let introStart = 0
let reduced = false
let observer: ResizeObserver | undefined
let drag: { id: number; px: number; py: number; x: number; y: number } | null = null

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

function paint() {
  if (!phone.value || !lens.value || !plane.value) return
  const x = pos.x * em
  const y = pos.y * em
  const bezel = PHONE.bezel * em
  phone.value.style.transform = `translate3d(${x}px, ${y}px, 0)`
  lens.value.style.transform = `translate3d(${-x - bezel}px, ${-y - bezel}px, 0)`
  const tiltY = -13 + (pos.x / SHEET.w) * 10
  const tiltX = 13 - (pos.y / SHEET.h) * 8
  plane.value.style.transform = `perspective(${em * 75}px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) rotateZ(3deg)`
}

function tick(now: number) {
  frame = 0
  if (!arrived.value) {
    if (!introStart) introStart = now
    const t = clamp((now - introStart) / INTRO_MS, 0, 1)
    pos.y = START.y + (FINAL.y - START.y) * ease(t)
    pos.x = START.x + (FINAL.x - START.x) * ease(clamp(t * 1.25 - 0.25, 0, 1))
    if (t === 1) arrived.value = true
    else frame = requestAnimationFrame(tick)
    paint()
    return
  }
  const k = 1 - Math.exp((-Math.min(now - last, 50) / 1000) * 8)
  last = now
  const dx = target.x - pos.x
  const dy = target.y - pos.y
  if (Math.abs(dx) + Math.abs(dy) < 0.01) {
    Object.assign(pos, target)
  } else {
    pos.x += dx * k
    pos.y += dy * k
    frame = requestAnimationFrame(tick)
  }
  paint()
}

function aim(x: number, y: number) {
  if (!arrived.value || reduced) return
  target.x = clamp(x, -1, SHEET.w - PHONE.w + 1.4)
  target.y = clamp(y, -1.5, SHEET.h - PHONE.h + 1.5)
  if (!frame) {
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
}

function onDown(event: PointerEvent) {
  if (event.pointerType === 'mouse') return
  drag = { id: event.pointerId, px: event.clientX, py: event.clientY, x: pos.x, y: pos.y }
}

function onMove(event: PointerEvent) {
  if (event.pointerType === 'mouse') {
    const box = stage.value?.getBoundingClientRect()
    if (!box) return
    aim((event.clientX - box.left) / em - PHONE.w / 2, (event.clientY - box.top) / em - PHONE.h / 2)
  } else if (drag?.id === event.pointerId) {
    aim(drag.x + (event.clientX - drag.px) / em, drag.y + (event.clientY - drag.py) / em)
  }
}

function onLeave(event: PointerEvent) {
  if (event.pointerType === 'mouse') aim(FINAL.x, FINAL.y)
}

function endDrag() {
  drag = null
}

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const measure = () => {
    if (stage.value) em = stage.value.offsetWidth / SHEET.w
    paint()
  }
  if (reduced) {
    Object.assign(pos, FINAL)
    arrived.value = true
  }
  measure()
  if (stage.value && 'ResizeObserver' in window) {
    observer = new ResizeObserver(measure)
    observer.observe(stage.value)
  }
  if (!reduced) frame = requestAnimationFrame(tick)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observer?.disconnect()
})
</script>

<template>
  <div>
    <p class="sr-only">
      Exemple : un téléphone passe au-dessus d’un bulletin papier. Dans son écran, les notes et les coefficients
      apparaissent en version numérique, puis la moyenne, 15,80 sur 20, est entourée au stylo rouge.
    </p>
    <div
      ref="stage"
      class="stage"
      aria-hidden="true"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerleave="onLeave"
      @pointerup="endDrag"
      @pointercancel="endDrag"
    >
      <div ref="plane" class="plane">
        <ReportSheet :circled="arrived" />
        <div ref="phone" class="phone">
          <div class="screen">
            <div ref="lens" class="lens"><ReportSheet digital :circled="arrived" /></div>
            <i class="corner tl" /><i class="corner tr" /><i class="corner bl" /><i class="corner br" />
          </div>
          <i class="speaker" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.stage { position: relative; width: 22em; height: 29em; margin-inline: auto; font-size: clamp(12px, 3.75vw, 15px); touch-action: pan-y; clip-path: inset(0 -3em -6em -3em); }
@media (min-width: 1024px) { .stage { font-size: clamp(15px, 1.35vw, 19px); } }
.plane { position: absolute; inset: 0; will-change: transform; }
.phone { position: absolute; top: 0; left: 0; width: 12.6em; height: 18.4em; border-radius: 2em; background: #0b0f0d; box-shadow: 0 0 0 1px #56625a, 0 2.2em 3em -0.6em rgb(0 0 0 / 0.65), 0 0.5em 1em rgb(0 0 0 / 0.35); transform: translate3d(1em, -7em, 0); will-change: transform; cursor: grab; }
.screen { position: absolute; inset: 0.5em; overflow: hidden; border-radius: 1.55em; background: #fff; }
.lens { position: absolute; top: 0; left: 0; width: 22em; height: 29em; will-change: transform; }
.speaker { position: absolute; top: 0.95em; left: 50%; width: 3em; height: 0.75em; margin-left: -1.5em; border-radius: 1em; background: #0b0f0d; }
.corner { position: absolute; width: 1.3em; height: 1.3em; border: 0 solid #f5c542; }
.tl { top: 1.3em; left: 0.7em; border-width: 3px 0 0 3px; border-top-left-radius: 0.5em; }
.tr { top: 1.3em; right: 0.7em; border-width: 3px 3px 0 0; border-top-right-radius: 0.5em; }
.bl { bottom: 0.7em; left: 0.7em; border-width: 0 0 3px 3px; border-bottom-left-radius: 0.5em; }
.br { bottom: 0.7em; right: 0.7em; border-width: 0 3px 3px 0; border-bottom-right-radius: 0.5em; }
</style>
