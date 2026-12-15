# NoteSnap

Photographie ton bulletin, vérifie les notes lues, obtiens ta moyenne pondérée. Application web 100 % frontend : la photo est lue dans le navigateur (Tesseract.js) et les analyses restent dans le `localStorage` de l'appareil. Aucun serveur, aucune clé API.

Stack : Vue 3, TypeScript, Vite, Tailwind CSS 4, Vue Router, Pinia, Lucide, Chart.js, Tesseract.js, jsPDF.

## Installation

```bash
npm install
npm run dev        # copie d'abord les fichiers OCR dans public/ocr
npm test           # tests Vitest (calculs, statistiques, analyse du texte OCR)
npm run lint
npm run build
npm run preview    # puis : npm run test:e2e (Playwright, parcours complet avec le vrai OCR)
```

Node 22.12 ou plus. `npm run copy-ocr` copie le worker, le cœur WASM et les données de langue (français, anglais) de `node_modules` vers `public/ocr` : ils sont servis par le site lui-même, sans CDN, et ne sont téléchargés qu'au moment du scan.

## Architecture

```
src/domain/   logique pure et testée : grades.ts (moyennes, validation), stats.ts, format.ts, text.ts
src/ocr/      preprocess.ts (image) → provider (moteur) → parser.ts (texte → matières) ; pipeline.ts les enchaîne
src/stores/   Pinia : analyses (historique), scan (analyse en cours), settings
src/services/ storage.ts (seul accès au localStorage), pdf.ts
src/views/    un écran par route ; components/ : coquille, logo, landing
```

Parcours : Importation → Lecture (progression réelle) → **Vérification** (tableau toujours modifiable) → Résultat → Enregistrer / PDF / Partager.

Calculs : notes ramenées sur une échelle commune ; moyenne pondérée = Σ(note × coef) ÷ Σ coef ; moyenne simple si aucun coefficient ; une matière sans note n'est jamais comptée ; un coefficient manquant vaut 1 quand d'autres matières en ont. Les exemples de démonstration sont exclus des statistiques.

Pour synchroniser plus tard (compte, base de données) : remplacer `services/storage.ts` et les actions du store `analyses` par des appels API ; les vues n'ont pas à changer.

## Brancher un autre moteur OCR

1. Implémenter `OcrProvider` (`src/ocr/types.ts`) : `recognize()` reçoit l'image nettoyée, la version binarisée et la photo d'origine.
   - moteur classique : renvoyer `{ kind: 'words', document }` (mots + positions), le parser fait le reste ;
   - IA multimodale : renvoyer `{ kind: 'table', report }` avec les lignes déjà structurées.
2. L'ajouter dans `src/ocr/registry.ts`.
3. **Ne mettre aucune clé secrète dans le frontend** : appeler une fonction serveur (ex. Vercel Function) qui garde la clé, et déclarer `runsLocally: false` pour que l'interface prévienne l'élève que l'image quitte son appareil.

## Filmer le bulletin, enchaîner plusieurs bulletins

- « Filmer le bulletin » ouvre un viseur (`src/components/CameraCapture.vue`) : au clic, 5 images sont prises à la suite et la plus nette est gardée (`src/ocr/sharpness.ts`), puis la lecture démarre seule.
- Dès l'ouverture du viseur, le moteur de lecture est téléchargé et démarré (`warmUp`). Il reste prêt 90 s entre deux bulletins : le suivant ne recharge rien.
- Le nom de l'élève est lu après « Nom », « Nom et prénoms » ou « Élève » au-dessus du tableau, puis proposé dans le champ « Nom de l'élève ». Il est à vérifier, comme les notes.
- « Scanner le suivant » enregistre le bulletin en cours dans l'historique et rouvre la caméra.

## Téléphones anciens

Tailwind 4 produit du CSS récent. Un navigateur qui ne connaît pas `@layer` (Chrome avant 99, Safari avant 15.4) ignorerait toutes les règles : page sans aucun style. `postcss-preset-env` (voir `vite.config.ts`) réécrit le CSS pour Chrome 80+, Safari 13+ et Firefox 78+, et `npm run check:css` (lancé par la CI) refuse tout `@layer` ou requête `width >=` restant dans le CSS construit.

## Application installable (PWA)

`public/manifest.webmanifest` et `public/sw.js` (écrit à la main, sans dépendance) rendent NoteSnap installable. Hors connexion, seul ce qui a déjà été chargé une fois fonctionne : l’app, les pages visitées et, après une première lecture, le moteur OCR. Le service worker ne stocke aucune donnée d’élève et n’est actif qu’en production. Les icônes viennent de `scripts/make-icons.py`.

## Lecture par IA (optionnelle)

Quand la lecture locale se trompe (photo floue, document de travers), l'écran de vérification peut proposer « Relire avec l'IA ». Le bouton n'apparaît que si le serveur a une clé.

- La fonction serveur `api/lire.js` garde la clé ; elle n'est jamais envoyée au navigateur. L'image n'est ni enregistrée ni journalisée.
- Variables d'environnement à définir dans Vercel (Settings → Environment Variables), puis redéployer :
  - `IA_CLE` : la clé du fournisseur (obligatoire) ;
  - `IA_FOURNISSEUR` : `anthropic` (défaut) ou `gemini` ;
  - `IA_MODELE` : nom du modèle (défaut `claude-haiku-5-5` pour anthropic ; obligatoire pour gemini) ;
  - `IA_LIMITE_HEURE` (30) et `IA_LIMITE_JOUR` (300) : garde-fous en mémoire, propres à chaque instance.
- **Avant d'ajouter la clé, fixe un plafond de dépense chez le fournisseur.** `IA_LIMITE_HEURE` et `IA_LIMITE_JOUR` sont comptées en mémoire, propres à chaque instance de la fonction (elles repartent à zéro à chaque démarrage à froid) : elles freinent l'abus mais ne sont pas un plafond de dépense.
- La photo part chez un tiers : n'utilise ce mode qu'avec l'accord des personnes concernées (ce sont souvent des enfants).
- La lecture IA peut aussi se tromper : l'écran de vérification reste obligatoire.

## Déploiement

Dépôt GitHub relié à Vercel : chaque push sur `main` redéploie. `vercel.json` réécrit les routes vers `index.html` (SPA) et pose les en-têtes de sécurité.

## Limites connues

- L'OCR est fiable sur un bulletin imprimé, net et bien cadré ; il se trompe sur l'écriture manuscrite, les photos floues ou froissées et les tableaux très complexes. D'où l'étape de vérification obligatoire.
- Poids mesuré (compressé) : la landing pèse environ 120 Ko (dont 54 Ko de polices). La première lecture télécharge environ 2,2 Mo (moteur 1,4 Mo, français 0,7 Mo, worker 33 Ko), une seule fois : ensuite tout est en cache. Par défaut la photo n'est jamais envoyée (sauf si l'élève appuie sur « Relire avec l'IA », option décrite plus haut). Pas de mode hors ligne garanti.
- Données uniquement locales : vider les données du navigateur efface l'historique (utiliser l'export JSON des paramètres).
- La moyenne et l'appréciation sont indicatives : seul le bulletin officiel fait foi.
