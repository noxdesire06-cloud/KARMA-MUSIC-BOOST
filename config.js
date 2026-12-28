/* KARMA Music Boost — configuration.
   Laisser vide = mode 100 % local (données dans le navigateur du téléphone).
   Pour activer la synchronisation : créer un projet Supabase gratuit SÉPARÉ,
   exécuter supabase/schema.sql, puis renseigner l'URL du projet et la clé
   "publishable" (publique par conception, sécurité assurée par RLS).
   Ne jamais mettre de clé secrète / service_role ici. */
window.KARMA_MUSIC_CONFIG = {
  supabaseUrl: "",
  supabasePublishableKey: ""
};
