# KARMA Music Boost

PWA gratuite et indépendante pour piloter les sorties musicales d'Eric James
(distribuées via DistroKid) : pitchs playlists, clips courts, curateurs et
statistiques. Boucle de travail : **1 titre, 4 semaines, 3 extraits testés,
1 décision**. Aucun faux stream, aucun placement payé garanti, aucun échange
d'écoutes.

## V6.1 — corrections du test réel du 29 décembre 2026

Angle du jour en source unique par jour + plateforme + titre : packs, file
7 jours, file par canal et journal des publications portent toujours le même
angle, y compris après régénération, validation, « Fait / publié » et rotation
du focus. Carte Autopilote d'Aujourd'hui nommant le titre du jour, opportunité
HyperFollow ouvrant le lien réel du titre focus, régénération Suno à variation
visible à chaque clic, checklist « auto ✓ » non barrée. Badge V6.1, cache
service worker bumpé.

## V6 « Pilote Autonome »

Écran **Autopilote** (bouton 🤖 en haut, carte sur Aujourd'hui ; les 6 écrans
de navigation sont inchangés). Moteur déterministe 100 % local (JavaScript,
zéro token Muse, zéro serveur, 0 €) :

- **Plan du jour automatique** : 1 titre focus choisi par règles explicables
  (liens actifs, complétude de fiche, récence catalogue, chiffres saisis,
  rotation anti-répétition ; titres « En cours de traitement » exclus), 3 packs
  prêts TikTok 50 % / YouTube Shorts 30 % / Instagram Reels 20 % (accroche
  3 s, texte à l'écran, légende, hashtags, mots-clés, lien HyperFollow réel,
  horaire conseillé, checklist qualité), boutons Copier / Partager / Valider /
  Fait / Régénérer l'angle. Pack refusé sans lien réel. File des 7 prochains
  jours et journal des décisions en français clair.
- **Publication automatique** (choix d'Eric-James du 2026-12-29, activée par
  défaut, pause immédiate possible) : file par canal avec statuts honnêtes.
  Instagram, Facebook et Threads sont connectés côté Muse (publication via
  Muse quand il le demande, minimum de tokens ; l'app prépare la demande à
  copier). TikTok et YouTube n'ont pas de connexion de publication gratuite
  active ici (API officielle avec autorisation du compte requise) :
  publication manuelle en 1 tap. La PWA locale seule ne publie pas sans
  serveur ni clés, et aucune clé/mot de passe n'est stocké dans l'app.
  Chaque publication est journalisée (canal, titre, date, statut).
- **Apprentissage par les chiffres réels** : saisie rapide vues/écoutes/saves
  par publication (en plus des expériences et clips existants) ; plateforme,
  angle et créneau gagnants recalculés avec la preuve chiffrée. Sans saisie,
  l'app le dit et garde les réglages de départ V5 étiquetés comme tels.
- **Veille opportunités** : sources officielles gratuites vérifiées le
  2026-12-29 (pitch Spotify for Artists, outils DistroKid/HyperFollow,
  TikTok for Artists, YouTube pour les artistes, Instagram, Deezer/Apple),
  score pertinence/coût (0 € obligatoire, sinon écartée)/effort/délai, statut
  à faire/fait/écarté, action concrète et titre du catalogue proposé. Aucune
  deadline inventée (« à vérifier sur la source » quand elle n'est pas
  officielle). Les appels sync sans source officielle vérifiable sont écartés.
- **Pipeline Suno** : idées → prompt Suno prêt à copier (style, structure,
  trame de paroles selon l'angle, régénérable), statuts idée/généré/à
  retravailler/prêt DistroKid/distribué, checklist avant distribution (droits
  selon l'offre Suno = point de contrôle à vérifier par Eric-James, aucune
  condition commerciale affirmée), alias KarManoX / SEMPER REX / S E J /
  E J S / KaorMoniX, lien suno.com.
- **Économie musique** : registre local revenus/coûts par titre/plateforme/
  mois (saisie + import CSV `date,titre,plateforme,type,montant,label`),
  totaux, solde, revenu par titre, objectifs par palier existants, export
  CSV/JSON. Aucune connexion bancaire, aucun chiffre pré-rempli.
- **Autonomie expliquée dans l'app** : ce qu'elle fait seule, ce qui reste à
  Eric-James, export/import complet de l'état (écran Import / Sauvegarde).
  `tools/autopilot_digest.py` (stdlib uniquement) génère un résumé texte du
  plan à partir d'un export JSON. Aucun workflow GitHub actif ajouté.

Catalogue DistroKid réel inchangé : 239 titres, 51 liens HyperFollow,
38 liens Spotify/Apple, 13 en traitement, 188 sans lien ; baseline
36 830 vues/365 j, TikTok dominant. Données localStorage existantes
préservées par migration douce (nouveaux champs ajoutés seulement).

Limites honnêtes : la PWA ne publie pas littéralement toute seule et ne
récupère pas automatiquement les chiffres des plateformes ; la publication
auto passe par Muse (Instagram/Facebook/Threads) ou en 1 tap
(TikTok/YouTube), et l'apprentissage dépend des chiffres saisis.

## Utilisation immédiate (mode local)

Ouvrir `index.html` via un serveur local ou GitHub Pages. Les données vivent
dans le navigateur du téléphone (localStorage). Exporter une sauvegarde JSON
chaque semaine depuis l'écran Import / Sauvegarde (bouton ⇅).

Écrans : Aujourd'hui (3 actions maximum), Titres (catalogue, calendrier
J-28 → J+28, pitchs copiables), Contenu (3 accroches testées, gagnant
automatique), Playlists (curateurs + playlists personnelles), Stats (relevés,
score /100 transparent, médiane du catalogue), Pilotage, Moteur de
visibilité (🚀), Connexions (🔗), Autopilote V6 (🤖), Import / Sauvegarde (⇅).

## Synchronisation Supabase (optionnelle)

Voir `DEPLOIEMENT.md`. Projet Supabase gratuit séparé, schéma dans
`supabase/schema.sql` (un document JSON par utilisateur, RLS stricte),
configuration dans `config.js`. Sans configuration, l'application reste
100 % locale.

## Tests

```bash
python3 -m unittest discover -s tests -v
python3 tools/autopilot_digest.py karma-music-boost-sauvegarde.json
```

## Structure

- `index.html`, `styles.css`, `app.js` — interface mobile-first
- `core.js` — logique pure testable (calendrier, scores, CSV, ICS, textes,
  moteur Autopilote V6 : focus, packs, apprentissage, opportunités, Suno,
  économie)
- `catalogue.js` — catalogue DistroKid réel (239 titres, inchangé en V6)
- `config.js` — configuration Supabase (vide par défaut)
- `manifest.webmanifest`, `sw.js`, `icons/` — PWA installable Android
  (cache `karma-music-boost-v6-autopilote`)
- `supabase/schema.sql` — schéma + RLS
- `tools/autopilot_digest.py` — résumé texte local depuis un export JSON
- `.github/workflows/deploy.yml` — tests puis déploiement GitHub Pages
  (déploiement uniquement après validation d'Eric-James)

V5 Méthode des pros : statistiques, pack parfait, objectifs par palier.
V6 Pilote Autonome : plan du jour, publication automatique quand c'est
possible, apprentissage, opportunités, Suno, économie — sans tokens.
