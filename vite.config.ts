import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import postcssPresetEnv from 'postcss-preset-env'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    // Sans cela, la compression du CSS réécrit « min-width » en « width >= » (Chrome 104+) après coup.
    cssTarget: ['chrome80', 'edge80', 'firefox78', 'safari13'],
  },
  css: {
    postcss: {
      // Tailwind 4 écrit du CSS récent (@layer, requêtes « width >= », color-mix). Un navigateur qui ne
      // connaît pas @layer ignore alors TOUTES les règles : la page s'affiche sans aucun style.
      // On le réécrit pour des navigateurs plus anciens (téléphones Android et iPhone non mis à jour).
      plugins: [
        postcssPresetEnv({
          browsers: ['chrome >= 80', 'edge >= 80', 'firefox >= 78', 'safari >= 13'],
          features: { 'custom-properties': false },
        }),
      ],
    },
  },
})
