# KARMA Music Boost

PWA gratuite et indépendante pour piloter les sorties musicales d'Eric James
(distribuées via DistroKid) : pitchs playlists, clips courts, curateurs et
statistiques. Boucle de travail : **1 titre, 4 semaines, 3 extraits testés,
1 décision**. Aucun faux stream, aucun placement payé garanti, aucun échange
d'écoutes.

## Utilisation immédiate (mode local)

Ouvrir `index.html` via un serveur local ou GitHub Pages. Les données vivent
dans le navigateur du téléphone (localStorage). Exporter une sauvegarde JSON
chaque semaine depuis l'écran Import / Sauvegarde (bouton ⇅).

Écrans : Aujourd'hui (3 actions maximum), Titres (catalogue, calendrier
J-28 → J+28, pitchs copiables), Contenu (3 accroches testées, gagnant
automatique), Playlists (curateurs + playlists personnelles), Stats (relevés,
score /100 transparent, médiane du catalogue).

## Synchronisation Supabase (optionnelle)

Voir `DEPLOIEMENT.md`. Projet Supabase gratuit séparé, schéma dans
`supabase/schema.sql` (un document JSON par utilisateur, RLS stricte),
configuration dans `config.js`. Sans configuration, l'application reste
100 % locale.

## Tests

```bash
python3 -m unittest discover -s tests -v
```

## Structure

- `index.html`, `styles.css`, `app.js` — interface mobile-first
- `core.js` — logique pure testable (calendrier, scores, CSV, ICS, textes)
- `config.js` — configuration Supabase (vide par défaut)
- `manifest.webmanifest`, `sw.js`, `icons/` — PWA installable Android
- `supabase/schema.sql` — schéma + RLS
- `.github/workflows/deploy.yml` — tests puis déploiement GitHub Pages

V5 Méthode des pros : statistiques, pack parfait, objectifs par palier.
