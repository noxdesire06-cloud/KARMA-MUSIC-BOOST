# Déploiement KARMA Music Boost (0 €)

## 1. GitHub Pages

1. Créer un dépôt public, par exemple `KARMA-MUSIC-BOOST`, et y pousser ce dossier.
   Le code peut être public : il ne contient aucun secret ni donnée personnelle.
2. Dans le dépôt : **Settings → Pages → Source : GitHub Actions**.
3. Le workflow `.github/workflows/deploy.yml` lance les tests puis déploie.
   Attention : le connecteur GitHub ne peut pas écrire les fichiers
   `.github/workflows/` (403) ; pousser via git ou l'interface web avec la
   session d'Eric-James.
4. Ouvrir l'URL Pages sur le Xiaomi, menu du navigateur →
   **Installer l'application / Ajouter à l'écran d'accueil**.

## 2. Supabase (synchronisation optionnelle)

Sans cette étape, l'application fonctionne en local sur le téléphone.

1. Créer un **second projet Supabase gratuit**, séparé de Karma Village
   (le plan gratuit autorise 2 projets actifs).
2. **SQL Editor** → coller `supabase/schema.sql` → Run.
   Cela crée la table `app_state` avec Row Level Security : chaque utilisateur
   ne voit que sa propre ligne.
3. **Authentication** : activer e-mail/mot de passe et/ou lien magique.
   Désactiver la confirmation e-mail si on veut une inscription immédiate.
4. **Settings → API** : copier l'URL du projet et la clé **publishable**
   (jamais la clé secrète / service_role) dans `config.js` :

   ```js
   window.KARMA_MUSIC_CONFIG = {
     supabaseUrl: "https://VOTRE-PROJET.supabase.co",
     supabasePublishableKey: "sb_publishable_..."
   };
   ```

5. Re-déployer. Dans l'application, écran Import / Sauvegarde (⇅) :
   se connecter, puis **Envoyer vers Supabase** / **Récupérer depuis Supabase**.

Limites du gratuit : un projet Supabase peu actif peut être mis en pause
après environ une semaine et il n'y a pas de sauvegarde automatique.
L'export JSON hebdomadaire reste donc la vraie sauvegarde.

## 3. Sécurité

- Aucun mot de passe DistroKid / Spotify / TikTok / Instagram dans l'application.
- La clé publishable est publique par conception ; la protection vient des
  règles RLS du schéma.
- Les données privées ne sont jamais dans le dépôt GitHub public.
