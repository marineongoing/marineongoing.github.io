# marineongoing : mes apps perso (Life, Study, Body, Work)

Ce fichier présente le projet à Claude Code. Lis-le avant toute modification.

## Qui je suis et comment me parler

- Je m'appelle Marine. Je ne suis pas développeuse : explique simplement, en français, sans jargon.
- Tous les textes visibles dans les apps sont en français (tutoiement), sans emoji.
- Avant de modifier, dis-moi en une ou deux phrases ce que tu vas changer. Après, résume ce qui a changé et comment le vérifier.
- Demande toujours mon accord avant de publier (git push) ou de modifier la base Supabase.

## Organisation du site

Site statique publié par GitHub Pages sur https://marineongoing.github.io (branche `main`). Pas de build, pas de framework : chaque app est un seul fichier HTML (CSS et JS inclus).

```
index.html              page de lancement : life, study, body (+ réglages icônes / fond / flou, gardés en localStorage)
manifest.webmanifest    manifest de la page de lancement
sw.js                   « kill switch » : désinstalle l'ancien service worker qui contrôlait tout le site
icon-*.png              icônes de la page de lancement
life/                   app Life (ex « Mon quotidien ») : Accueil, Goals, Journal ; le menu « Plus » range Health, Habits, Finance, Career, À faire ; Réglages (ex « Gestion »)
study/                  app Study (BTS NDRC à l'INSEEC) : cours, devoirs, évaluations, révisions, alternance
body/                   app Body (calisthénie) : dashboard, séance du jour, plan, skills, yoga, habitudes, profil (mesures, photos avant / après)
vie/                    ancienne adresse : redirige vers /life/ et désinstalle son ancien service worker
supabase/migrations/    scripts SQL de la base (à appliquer dans l'ordre)
```

Work (dashboard d'alternance OTA & ventes flash chez Pierre & Vacances) est encore un artefact Claude :
https://claude.ai/artifact/MdVHPkN3pLHnB1bJggHRQi. Il n'est plus sur la page de lancement. À migrer plus tard vers `work/` sur Supabase.

## Règles à respecter à chaque modification

1. **Ne modifie que les fichiers concernés**, au bon endroit : la page de lancement est `index.html` à la racine, Life est `life/index.html`, Study est `study/index.html`. Ne copie jamais le fichier d'une app à la racine.
2. **Service worker** : à chaque modification d'une app, augmente le numéro de cache dans son `sw.js`
   (`life/sw.js` : `mon-quotidien-vNN`, `study/sw.js` : `bts-ndrc-vNN`, `body/sw.js` : `body-vNN`). Sinon l'iPhone garde l'ancienne version.
   Un service worker ne doit supprimer que les caches de son propre préfixe.
3. **Mobile et ordinateur** : chaque changement doit fonctionner sur iPhone (largeur 390 px) et sur ordinateur. Vérifie les deux.
4. **Teste en local avant de publier** : lance `python3 -m http.server 8000` à la racine, ouvre http://localhost:8000, vérifie la page modifiée et la console (aucune erreur).
5. **Ne perds jamais de données** : Life garde une copie locale (localStorage `vie2-cache`) et renvoie à Supabase tout ce qui n'y est pas encore. Ne casse pas ce mécanisme (`loadAll`, `saveItem`, `patch`, liste `dead` des éléments supprimés).
6. **Vérification** : avant de publier, lance le sous-agent `verificateur` (`.claude/agents/verificateur.md`) sur les changements, ou au moins `python3 .claude/outils/verifier.py` (syntaxe, erreurs à l'ouverture sur iPhone et ordinateur, caches, secrets). Le sous-agent signale les bugs ; il ne corrige que si on lui dit « corrige ».
7. **Publication** : un seul commit par modification, message en français clair (ex. « Life : aura plus grande sur mobile »), puis `git push` après mon accord. GitHub Pages republie en 1 à 2 minutes.
8. **Base de données** : toute modification de la base passe par un nouveau fichier `supabase/migrations/NNN_description.sql`, idempotent (`create table if not exists`, `create or replace function`…), jamais de `drop table` ou de suppression de données sans me le demander explicitement.

## Sécurité (le dépôt est PUBLIC)

- Tout ce qui est poussé sur GitHub est visible par tout le monde.
- La clé « publishable » Supabase (`sb_publishable_…`) peut rester dans les fichiers HTML : elle est faite pour ça, la sécurité vient des règles RLS.
- La bibliothèque Supabase est hébergée sur le site (`lib/supabase-2.120.0.js`, copie exacte du paquet npm) : pas de CDN pour elle. Toute autre bibliothèque chargée depuis un CDN doit avoir une version exacte et une empreinte `integrity` (comme heic-to dans Study).
- Chaque page (`index.html`, Life, Study, Body) a une règle `Content-Security-Policy` dans une balise `<meta>` en tête : seuls le site, Supabase, jsDelivr et Google Fonts sont autorisés. Si une app doit appeler un nouveau site, ajoute-le à cette règle dans la page concernée, sinon le navigateur bloque l'appel.
- Les captures du README (`captures/`) doivent montrer des données inventées, jamais les vraies (santé, budget, rendez-vous).
- Ne mets JAMAIS dans le dépôt : la clé `service_role`, un mot de passe, un jeton d'accès Supabase ou GitHub, ma clé privée du raccourci Santé, ni mes données personnelles (budget, adresse e-mail, santé).

## Supabase

Projet : `https://hfspexqbzmomrntlaqpn.supabase.co` (partagé par Life et Study, même connexion e-mail + mot de passe, session partagée car même origine).

Tables (toutes avec RLS : chaque utilisatrice ne voit que ses lignes, `user_id = auth.uid()`) :

- `docs` (Study) : `user_id`, `id`, `data jsonb`, `updated_at`. Ne pas modifier sa structure. Onglet Révisions : une ligne `rb-<matière>` par matière (banque de questions : `ch` notions, `it` exercices de types q, v, f, t, m, o, c, `gen` notes déjà traitées par Claude, `from` date d'import des artefacts) et une ligne `rp-<matière>` (progression : réponses, records, notes des cas). Claude complète `rb-` à la fermeture d'une note (avec recherche d'annales sur internet). La liste `dead` garde les notes supprimées. File « abonnement » : les demandes longues de Study (banque de révisions, synthèses, fiches, tests de synthèse) sont des lignes `cq-<id>` (`kind` rx, syn, fiche ou quiz, `prompt`, `meta`, `st` = `wait`). Une tâche programmée Claude Code (toutes les 3 heures, payée par l'abonnement) répond au `prompt` et met `st` = `done` + `text` (ou `error`) + `_rev` (millisecondes actuelles) ; Study applique le résultat puis supprime la ligne. `prefs.sub = false` remet l'ancien fonctionnement par la clé API. Life lit seulement la ligne `certs` (certificats et cours cochés) pour l'onglet Career, sans jamais y écrire : `certList()` affiche ces certificats et masque les fiches `cert` du même nom saisies dans Life.
- `vie_days` (Life) : une ligne par jour. `data` contient notamment `moods` (liste de 1 à 5), `mood` (compatibilité), `tags`, `note`, `water`, `steps`, `sleep`, `sport` [{type,min,int}], `flow`, `pain` (douleurs : `legere`, `moyenne`, `forte`, `intense`), `sym`, `doneX`, `src` (origine « sante » ou « app »), `journal` (page du Journal), `journalAt` (date et heure de la dernière écriture de la page), `journalRaw` (texte d'avant la mise au propre), `journalRecos` (recos de Claude sur la page), `habits` (identifiants des habitudes cochées à la main ce jour-là).
- `vie_items` (Life) : `id`, `kind`, `data`. kinds : `todo` (`text`, `date` = jour d'ajout, `due` = date limite, `done`), `exp` (dépense variable), `fix` (dépense fixe, avec `from`/`to`/`months`), `inc` (revenu, `rec` = « Chaque mois » ou « Ponctuel »), `idea` (boîte à idées du Journal : `text`, `date` = jour, `at` = date et heure d'ajout ; une idée notée coche aussi l'habitude liée au Journal), `event`, `cert`, `contact`, `goal` (avec `steps`), `habit` (`name`, `link` = donnée de l'app qui la coche toute seule, « Moi, à la main » ou « Moi, plusieurs jours par semaine » (cochée à la main, faite pour toute la semaine une fois `target` jours cochés), `target` facultatif, `unit` = unité libre de l'objectif pour une habitude cochée à la main, `from` = date de création).
- `vie_prefs` (Life) : réglages (prénom, habitude du moment `focusHabit` (id d'une fiche `habit`), profil, objectifs, épargne `savings`, ajustements du reste à vivre `rav`, date de pose du stérilet hormonal `iud`, personnalisation `theme` (fond, teinte, flous, police, teintes des émotions), recos de Claude…).
- `vie_tokens` (Life) : empreinte SHA-256 de la clé privée du raccourci Santé.
- `cali_state` (Body) : une ligne par utilisatrice (`user_id`, `data jsonb` = tout le carnet : séances `logs`, habitudes `habits`, niveaux `levels`, mesures `meas`, liste des photos `photos`, `today`, `cardio`, `avatar`; `at` = horodatage de la dernière sauvegarde). Body garde une copie locale (localStorage `carnet-calis-v1`) et la version la plus récente gagne.
  Life lit aussi cette ligne au chargement, sans jamais y écrire (`S.bodyLogs`, gardé dans `vie2-cache`, fonction `bodyLogsOf`) : les séances de `data.logs` s'ajoutent au sport du jour dans Health (`sportOf`, type « Muscu », « Cardio » pour la séance cardio zone 2, « Yoga » pour la récup active, sans doublon avec un sport du même type saisi à la main), comptent pour l'habitude liée à « Sport » et cochent les habitudes liées à « Séance Body ».
- Stockage `cali-photos` (Body, privé) : `<user_id>/<id>.jpg` pour les photos avant / après et `<user_id>/avatar.jpg` pour la photo de profil, lues par liens signés.

Fonctions :
- `vie_save(p_day, p_patch)` : fusionne un patch dans la journée (appelée par Life).
- `vie_import(p_token, p_day, p_steps, p_sleep, p_flow)` : appelée par le raccourci iPhone, vérifie la clé, accepte le sommeil en heures, minutes ou secondes.
- Edge Function `claude` (Haiku pour les petites demandes, Sonnet pour internet et au-delà de 4000 tokens, réflexion coupée) : relaie les appels à l'API Claude pour les recos (Study et Life) et pour le Journal de Life (mise au propre, recos). Elle a besoin de deux secrets Supabase nommés `ALLOWED_EMAIL` et `ANTHROPIC_API_KEY` ; sans eux, elle répond « not_allowed ». Réponses limitées à 12000 tokens (les tests de synthèse vont jusqu'à 30 questions). Avec `stream: true` (Study), la réponse est renvoyée au fur et à mesure pour éviter les coupures sur iPhone. Avec `web_search: true` (Study, révisions), Claude cherche des sujets d'annales du BTS NDRC (3 recherches au plus). Avec `web_fetch: true` (Study, ajout d'une formation dans « Après le BTS »), Claude peut lire la page du lien (outil `web_fetch`, 4 lectures au plus) pour remplir le toggle de la formation. Source : `supabase/functions/claude/index.ts`.

## Principes de Life (refonte de novembre 2026)

Life ne doit presque rien demander à remplir : elle va chercher les infos et vient à moi.
- Navigation : 3 pages au quotidien (Accueil, Goals, Journal) + « Plus » (Health, Habits, Finance, Career, À faire). Aucune page ni donnée supprimée (`NAV`, `MORE`, `navHTML()`).
- Accueil : la prochaine étape non faite, tous objectifs confondus (`nextStepCard`), une seule habitude « du moment » (`vie_prefs.focusHabit`, `focusHabitCard`), le rendez-vous du soir (`eveningCard`), et deux infos automatiques : phase du cycle et reste à vivre par jour jusqu'à la fin du mois (`lifeInfos`).
- Journal : si la page du jour est vide, « Ta page du soir » pose 3 questions (`CHECKIN`) + humeur + habitude du moment ; les réponses deviennent la page (`journal`, `journalAt`). Le texte libre et la dictée restent en dessous.
- Prochaine étape prévue : Claudo (assistant vocal sur le Mac) écrira dans Life à la voix (check-in du soir, objectifs).

## Design (identique sur la page de lancement, Life, Study et Work)

- Fond : photo floutée (palmiers sur ordinateur, coucher de soleil sur mobile), voile sombre chaud par-dessus.
- Panneaux en « verre liquide » : fond blanc translucide léger, bordure blanche fine, `backdrop-filter: blur(16px)`.
- Texte blanc, police **Sora** (fine : 200-300 pour les titres). Éléments sélectionnés : fond blanc, texte `#1B1B1D`.
- Navigation : icônes des onglets en haut (icône + nom sur ordinateur, icônes seules sur mobile, juste après l'hibiscus).
- Life : l'hibiscus détouré en haut à gauche (image `FLOWER`, avec une aura animée et un rebond au clic) ouvre un menu déroulant, même design que Study (`.flmenu`, `flMenuItems()`) : Historique (page `gestion` avec `S.gsub = "hist"`), Préférences, Personnalisation, Accueil marineongoing.
- Couleurs des émotions (Life) : pastels assortis à l'hibiscus : Heureuse `#FFB070`, Enjouée `#FF8C9E`, Fatiguée `#8CCBE3` (gris-bleu brume), Anxieuse `#E77FBF`, Triste `#94A0FF` (pervenche).
  L'aura de l'accueil mélange les 2 émotions les plus fréquentes des 7 derniers jours (une 3e en cas d'égalité).
- Palette pastel vive commune à toute l'app Life (accents, catégories, graphiques, conseils) : pêche `#FFB070`, rose `#FF8C9E`, corail doux `#FF6F8A`, orchidée `#E77FBF`, lilas `#B49CFA`, pervenche `#94A0FF`, bleu ciel `#8FBEFA`, gris-bleu brume `#8CCBE3`, sable `#FFD98A`. Pas de vert ni de couleur criarde.
- Page Health dans la même palette pastel : règles `#FF6F8A`, phase folliculaire `#8CCBE3`, ovulation `#FFB070`, phase lutéale `#B49CFA`, eau `#8FBEFA`, sport `#FF8C9E`, pas `#FFB070`, sommeil `#B49CFA`.
- Style épuré : peu d'éléments, pas de cadres inutiles, pas de grosses pastilles.

## Points connus

- Le raccourci iPhone « Life » envoie pas, sommeil et règles (Clue via Apple Santé) à `vie_import`.
- Les réglages de la page de lancement sont propres à chaque appareil (localStorage `mog-launcher`).
- Body : bouton soleil / lune à gauche du lotus (profil) pour passer du mode clair (fond `bg.jpg`) au mode sombre (fond `bg-dark.jpg`, classe `html.dark`) ; choix gardé sur l'appareil (localStorage `body-theme`).
- Life, page Réglages > Personnalisation : les choix sont gardés dans `vie_prefs.theme` et appliqués par `applyTheme()`. La photo de fond choisie reste sur l'appareil (localStorage `vie2-bg`). Les couleurs des émotions ci-dessus sont les valeurs d'origine.
- Idées en attente : widget iPhone avec Scriptable, migrer Work sur Supabase, importer les séances de sport depuis Forme.
