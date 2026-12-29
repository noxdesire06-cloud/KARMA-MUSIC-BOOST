/* KARMA Music Boost — application locale d'abord, Supabase optionnel. */
"use strict";
const C = window.KMBCore;
const CATALOG = window.KMB_CATALOG || { tracks: [], baseline: null };
const CATALOG_MIGRATION = "distrokid-239-v2-liens50";
const CFG = window.KARMA_MUSIC_CONFIG || {};
const LS_KEY = "karma-music-boost-v1";
const SESSION_KEY = "karma-music-boost-session";
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const todayISO = () => new Date().toLocaleDateString("en-CA");
const fmtDate = iso => iso ? new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "date à fixer";

const PLATFORM_LINKS = [
  ["DistroKid", "https://distrokid.com/"],
  ["Spotify for Artists", "https://artists.spotify.com/"],
  ["Deezer for Creators", "https://creators.deezer.com/"],
  ["Apple Music for Artists", "https://artists.apple.com/"],
  ["YouTube Studio", "https://studio.youtube.com/"],
  ["TikTok", "https://www.tiktok.com/"],
  ["Instagram", "https://www.instagram.com/"],
  ["ChatGPT", "https://chatgpt.com/"],
  ["LoreMotion", "https://www.loremotion.com/"]
];
/* V3 : liens officiels uniquement. DistroKid n'a pas d'API publique :
   connexion par boutons directs, tu te connectes sur leur site, aucun mot de passe ici. */
const DISTROKID_LINKS = [
  ["🎵 Mes musiques DistroKid", "https://distrokid.com/mymusic/"],
  ["🔗 HyperFollow (liens de partage)", "https://distrokid.com/hyperfollow/"],
  ["⬆ Nouvel upload", "https://distrokid.com/new/"],
  ["🎁 Outils promo (Playlist Spotlight, Wheel of Playlist…)", "https://distrokid.com/goodies/"],
  ["🏠 Accueil DistroKid", "https://distrokid.com/"]
];
const ARTIST_LINKS = [
  ["Spotify for Artists", "https://artists.spotify.com/"],
  ["Deezer for Creators", "https://creators.deezer.com/"],
  ["Apple Music for Artists", "https://artists.apple.com/"],
  ["YouTube Studio", "https://studio.youtube.com/"],
  ["TikTok", "https://www.tiktok.com/"],
  ["Instagram", "https://www.instagram.com/"]
];
const ARTIST_ACCOUNTS = [
  ["spotify", "Spotify for Artists réclamé", "https://artists.spotify.com/",
   "Pitchs, Canvas, stats d'écoute : indispensable avant chaque sortie."],
  ["deezer", "Deezer for Creators réclamé", "https://creators.deezer.com/",
   "Stats Deezer et profil artiste à jour."],
  ["apple", "Apple Music for Artists réclamé", "https://artists.apple.com/",
   "Stats Apple Music et page artiste."],
  ["youtube", "YouTube Official Artist Channel demandé", "https://studio.youtube.com/",
   "Chaîne officielle artiste : tes titres DistroKid regroupés sur ta chaîne."],
  ["tiktok", "Compte TikTok artiste prêt", "https://www.tiktok.com/",
   "Bio avec le lien HyperFollow, sons officiels rattachés à tes clips."]
];
const TRACK_STATUSES = ["À préparer", "En production", "Déposé DistroKid", "En cours de traitement", "Pitché", "Pré-save ouvert", "Sorti (catalogue)", "En pause"];
const HOOKS = ["Refrain immédiat", "Phrase-histoire", "Performance"];
const CONTENT_PLATFORMS = ["TikTok", "Instagram Reels", "YouTube Shorts", "YouTube", "Autre"];
const CONTENT_STATUSES = ["Idée", "À tourner", "Monté", "Programmé", "Publié", "Écarté"];
const CURATOR_STATUSES = ["À contacter", "Envoyé", "À relancer", "Répondu", "Ajouté", "Refusé", "Sans réponse"];
const STAT_PLATFORMS = ["Spotify", "Deezer", "Apple Music", "YouTube", "TikTok", "Instagram", "Autre"];

function blankTrack(patch) {
  return Object.assign({
    id: uid(), title: "", artist: "Eric James", status: "À préparer", releaseDate: "", catalogRank: "",
    genre: "", mood: "", story: "", comparables: "", isrc: "", upc: "", chorusStart: "",
    hyperfollow: "", spotify: "", deezer: "", apple: "", youtube: "", tiktok: "", instagram: "",
    scoreManual: { hook: "", intention: "", conversion: "", fit: "", exploit: "" }
  }, patch || {});
}
/* Catalogue DistroKid réel (catalogue.js) : 239 singles, rang 1 = plus récent. */
function catalogTracks() {
  return (CATALOG.tracks || []).map(rec => blankTrack(Object.assign({}, rec, {
    id: "dk-" + rec.catalogRank,
    /* Infos déjà connues de l'ancien titre de départ, conservées telles quelles. */
    ...(rec.title === "Enjoy your life" ? { genre: "Funk / rap", mood: "joyeuse, envie de vivre" } : {})
  })));
}
/* Migration unique : fusionne le catalogue sans écraser les données saisies.
   Le drapeau persisté évite toute réinjection si l'utilisateur supprime des titres. */
function migrateStateCatalog(s) {
  if (!s || s.catalogMigration === CATALOG_MIGRATION) return null;
  const merged = C.migrateCatalog(s.tracks || [], CATALOG.tracks || [], rec => "dk-" + rec.catalogRank);
  s.tracks = merged.tracks.map(t => blankTrack(Object.assign({}, t, { id: t.id })));
  s.catalogMigration = CATALOG_MIGRATION;
  return merged;
}
let catalogToastPending = false;
/* V6 : migration douce — les données localStorage existantes sont préservées,
   seuls les nouveaux champs sont ajoutés avec leurs valeurs de départ. */
function ensureV6(s) {
  s.version = 6;
  s.autopilot = Object.assign({ autoPublish: true, angleSeed: 0, angleSeeds: {},
    validated: {}, done: {}, history: [], lastPlan: null }, s.autopilot || {});
  if (s.autopilot.autoPublish === undefined) s.autopilot.autoPublish = true;
  s.autopilot.angleSeeds = s.autopilot.angleSeeds || {};
  s.autopilot.validated = s.autopilot.validated || {};
  s.autopilot.done = s.autopilot.done || {};
  s.autopilot.history = s.autopilot.history || [];
  s.autopilotResults = s.autopilotResults || [];
  s.publicationLog = s.publicationLog || [];
  s.opportunityStatus = s.opportunityStatus || {};
  s.sunoIdeas = s.sunoIdeas || [];
  s.economy = s.economy || [];
  return s;
}
function seedState() {
  return {
    version: 6,
    autopilot: { autoPublish: true, angleSeed: 0, angleSeeds: {}, validated: {}, done: {}, history: [], lastPlan: null },
    autopilotResults: [], publicationLog: [], opportunityStatus: {}, sunoIdeas: [], economy: [], lastBackup: "", tasksDone: {}, plan28: null, hookSeed: 0, hookTrackId: "", artistAccounts: {},
    experiments: [], visibilityDone: {}, contentSeed: 0, visibilityTrackId: "", packChecks: {},
    catalogMigration: CATALOG_MIGRATION,
    tracks: catalogTracks(),
    contents: [], stats: [],
    curators: [
      { id: uid(), kind: "personnelle", name: "L'essentiel d'Eric James", playlist: "L'essentiel d'Eric James", platform: "Spotify", genre: "Mes titres phares", contact: "", status: "À créer", sentDate: "", followDate: "", replyDate: "", result: "30 % mes titres / 70 % artistes compatibles" },
      { id: uid(), kind: "personnelle", name: "Playlist ambiance", playlist: "Bonne humeur / route / soirée", platform: "Spotify", genre: "Ambiance", contact: "", status: "À créer", sentDate: "", followDate: "", replyDate: "", result: "Titre principal tôt, ancien titre plus loin" },
      { id: uid(), kind: "personnelle", name: "Playlist découverte", playlist: "Découvertes proches de mon univers", platform: "Deezer", genre: "Découverte", contact: "", status: "À créer", sentDate: "", followDate: "", replyDate: "", result: "Mettre à jour toutes les 2 semaines" }
    ]
  };
}
let state = loadState();
let editingTrack = null, editingContent = null, editingCurator = null, editingStat = null;
let trackQuery = "", trackFilter = "Tous", trackArtist = "Tous", trackSort = "score", trackLimit = 30, statsTrackId = "", pendingImport = null;
let connectionsTrackId = "", lastPasteHtml = "";

function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) { catalogToastPending = true; return seedState(); }
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.tracks)) { catalogToastPending = true; return seedState(); }
    s.contents = s.contents || []; s.curators = s.curators || []; s.stats = s.stats || [];
    s.tasksDone = s.tasksDone || {}; s.lastBackup = s.lastBackup || "";
    s.plan28 = s.plan28 || null; s.hookSeed = s.hookSeed || 0; s.hookTrackId = s.hookTrackId || "";
    s.artistAccounts = s.artistAccounts || {}; s.experiments = s.experiments || [];
    s.visibilityDone = s.visibilityDone || {}; s.contentSeed = s.contentSeed || 0;
    s.visibilityTrackId = s.visibilityTrackId || ""; s.packChecks = s.packChecks || {}; ensureV6(s);
    if (migrateStateCatalog(s)) catalogToastPending = true;
    return s;
  } catch (e) { catalogToastPending = true; return seedState(); }
}
function save() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
  catch (e) { toast("Stockage local plein : exporte une sauvegarde."); }
}
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._h); toast._h = setTimeout(() => t.classList.remove("show"), 3200);
}
async function copyText(text, label) {
  try { await navigator.clipboard.writeText(text); toast((label || "Texte") + " copié."); }
  catch (e) {
    const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta);
    ta.select(); document.execCommand("copy"); ta.remove(); toast((label || "Texte") + " copié.");
  }
}
function download(name, content, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: type || "text/plain;charset=utf-8" }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const trackById = id => state.tracks.find(t => t.id === id);
const scoreOf = t => C.trackScore(t, state.contents, state.stats);
function allTasks() {
  const tasks = [];
  for (const t of state.tracks) for (const task of C.calendarFor(t))
    tasks.push(Object.assign({}, task, { done: !!state.tasksDone[task.key] }));
  return tasks.sort((a, b) => a.date.localeCompare(b.date));
}
function priorityActions() {
  const today = todayISO(); const actions = [];
  for (const task of allTasks()) {
    if (task.done) continue;
    const late = task.date < today;
    actions.push({ date: task.date, late, title: task.label + " — " + task.trackTitle,
      detail: (late ? "En retard · " : "") + fmtDate(task.date) + " · " + task.detail, key: task.key, kind: "task" });
  }
  for (const cur of state.curators) {
    if (cur.kind === "personnelle") continue;
    const due = cur.followDate && cur.followDate <= today && ["Envoyé", "À relancer"].includes(cur.status);
    if (due) actions.push({ date: cur.followDate, late: cur.followDate < today, kind: "curator",
      title: "Relancer " + (cur.name || cur.playlist || "un curateur"), detail: "Une seule relance, puis on arrête." });
  }
  for (const c of state.contents) {
    if (c.date && c.date <= today && !["Publié", "Écarté"].includes(c.status))
      actions.push({ date: c.date, late: c.date < today, kind: "content",
        title: "Publier : " + (c.title || c.hook), detail: c.platform + " · " + (trackById(c.trackId)?.title || "") });
  }
  return actions.sort((a, b) => (b.late - a.late) || a.date.localeCompare(b.date)).slice(0, 3);
}

/* ---------- Navigation ---------- */
function showScreen(name) {
  document.querySelectorAll(".screen").forEach(s => s.hidden = s.id !== "screen-" + name);
  document.querySelectorAll(".bottom-nav button").forEach(b => b.classList.toggle("active", b.dataset.screen === name));
  ({ today: renderToday, tracks: renderTracks, content: renderContent, playlists: renderPlaylists, stats: renderStats, pilotage: renderPilotage, visibility: renderVisibility, connections: renderConnections, backup: renderBackup, autopilot: renderAutopilot })[name]();
  window.scrollTo({ top: 0 });
}
document.querySelectorAll(".bottom-nav button").forEach(b => b.addEventListener("click", () => showScreen(b.dataset.screen)));
$("#open-backup").addEventListener("click", () => showScreen("backup"));
$("#open-connections").addEventListener("click", () => showScreen("connections"));
$("#open-visibility").addEventListener("click", () => showScreen("visibility"));
const openAutopilot = $("#open-autopilot");
if (openAutopilot) openAutopilot.addEventListener("click", () => showScreen("autopilot"));

/* ---------- Aujourd'hui ---------- */
function renderToday() {
  const actions = priorityActions();
  const ranked = state.tracks.map(t => ({ t, s: scoreOf(t) })).sort((a, b) => b.s.total - a.s.total);
  const top = ranked[0];
  const backupDue = !state.lastBackup || (Date.now() - new Date(state.lastBackup).getTime() > 7 * 864e5);
  $("#screen-today").innerHTML = `
    <h1>Aujourd'hui</h1>
    <p class="muted">1 titre, 4 semaines, 3 extraits testés, 1 décision. Voici tes 3 actions maximum.</p>
    ${backupDue ? `<div class="card"><strong>⚠ Sauvegarde à faire</strong>
      <p class="muted small">Exporte tes données une fois par semaine, surtout en mode local.</p>
      <button class="btn primary" data-action="goto-backup">Exporter maintenant</button></div>` : ""}
    ${actions.length ? actions.map(a => `
      <article class="card ${a.late ? "hero" : ""}">
        <span class="badge ${a.late ? "bad" : "warn"}">${a.late ? "En retard" : fmtDate(a.date)}</span>
        <h3>${esc(a.title)}</h3><p class="muted">${esc(a.detail)}</p>
        ${a.kind === "task" ? `<button class="btn primary" data-action="done-task" data-key="${esc(a.key)}">C'est fait ✓</button>` : ""}
        ${a.kind === "curator" ? `<button class="btn" data-action="goto" data-screen="playlists">Ouvrir Playlists</button>` : ""}
        ${a.kind === "content" ? `<button class="btn" data-action="goto" data-screen="content">Ouvrir Contenu</button>` : ""}
      </article>`).join("")
    : `<div class="empty">Aucune échéance urgente. Ajoute une date de sortie à un titre pour générer son calendrier J-28 → J+28.</div>`}
    ${top ? `<article class="card hero">
      <div class="row between"><div><span class="badge">Titre prioritaire</span>
      <h3>${esc(top.t.title || "Sans titre")} <span class="muted">— ${esc(top.t.artist)}</span></h3>
      <p class="muted small">${esc(top.s.verdict)} · ${esc(top.t.status)}${top.t.releaseDate ? " · sortie " + fmtDate(top.t.releaseDate) : ""}</p></div>
      <div class="score" aria-label="Score ${top.s.total} sur 100">${top.s.total}<small class="muted" style="font-size:16px">/100</small></div></div>
      <div class="meter"><i style="width:${top.s.total}%"></i></div>
      <button class="btn primary" data-action="edit-track" data-id="${top.t.id}">Ouvrir ce titre</button>
    </article>` : ""}
    ${(() => { const h = C.healthScore(state, todayISO()); const nba = C.nextBestAction(state, todayISO()); return `
    <article class="card hero">
      <div class="row between"><div><span class="badge">Pilotage · santé ${h.total}/100</span>
      <h3>Prochaine meilleure action</h3><p class="muted">${esc(nba.title)}</p></div>
      <div class="score">${h.total}<small class="muted" style="font-size:16px">/100</small></div></div>
      <div class="meter"><i style="width:${h.total}%"></i></div>
      <button class="btn primary" data-action="goto" data-screen="pilotage">Ouvrir le Pilotage</button>
    </article>`; })()}
    ${(() => { const ap = C.autopilotPlan(state, todayISO()); return `
    <article class="card hero">
      <span class="badge">🤖 Autopilote V6.1 · Pilote Autonome</span>
      <h3>Plan du jour prêt, publication automatique quand c'est possible</h3>
      ${ap.focus ? `<p><strong>Titre du jour : « ${esc(ap.focus.track.title || "")} » — ${esc(ap.focus.track.artist || "")}</strong></p>` : ""}`; })()}
      <p class="muted">Titre focus choisi et expliqué, 3 packs prêts, file 7 jours, opportunités gratuites, pipeline Suno et économie — 100 % local, zéro token. Instagram/Facebook/Threads via Muse, TikTok/YouTube en 1 tap.</p>
      <button class="btn primary big-btn" data-action="goto" data-screen="autopilot">Ouvrir l'Autopilote →</button>
    </article>
    <article class="card hero">
      <span class="badge">🔗 Connexions V6</span>
      <h3>DistroKid et plateformes reliés</h3>
      <p class="muted">Ouvre DistroKid, HyperFollow et tes comptes artistes en un tap. Colle un lien copié là-bas : il se range tout seul dans le bon titre.</p>
      <button class="btn primary big-btn" data-action="goto" data-screen="connections">Ouvrir les Connexions →</button>
    </article>
    <article class="card hero">
      <span class="badge">🚀 Moteur de visibilité V6 · Méthode des pros</span>
      <h3>Méthode des pros : statistiques du marché appliquées à ton catalogue</h3>
      <p class="muted">${state.tracks.length} titre(s) suivis · Pondération TikTok prioritaire, horaires conseillés, checklist pack parfait, fiches complétées, objectifs par palier et apprentissage de tes expériences.</p>
      <button class="btn primary big-btn" data-action="goto" data-screen="visibility">Ouvrir le moteur →</button>
    </article>
    <h2>Ouvrir mes plateformes</h2>
    <div class="grid links">${PLATFORM_LINKS.map(([n, u]) =>
      `<a class="btn" href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div>
    <p class="muted small">Règle d'or : aucun faux stream, aucun placement payé garanti, aucun échange d'écoutes. On pousse de vrais signaux : écoutes complètes, saves, ajouts en playlist, partages.</p>`;
}

/* ---------- Titres ---------- */
function field(label, name, value, attrs) {
  return `<label>${esc(label)}<input name="${name}" value="${esc(value ?? "")}" ${attrs || ""}></label>`;
}
function selectField(label, name, value, options) {
  return `<label>${esc(label)}<select name="${name}">${options.map(o =>
    `<option ${o === value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
}
function trackForm(t) {
  const m = t.scoreManual || {};
  return `<form class="card" data-form="track" data-id="${t.id}">
    <h3>${t.title ? "Modifier" : "Nouveau titre"}</h3>
    ${field("Titre", "title", t.title, "required")}
    ${field("Artiste", "artist", t.artist)}
    <div class="grid two">
      <div>${selectField("Statut", "status", t.status, TRACK_STATUSES)}</div>
      <div>${field("Date de sortie", "releaseDate", t.releaseDate, 'type="date"')}</div>
      <div>${field("Genre", "genre", t.genre)}</div>
      <div>${field("Ambiance", "mood", t.mood)}</div>
      <div>${field("ISRC", "isrc", t.isrc)}</div>
      <div>${field("UPC", "upc", t.upc)}</div>
      <div>${field("Début du refrain (ex. 0:42)", "chorusStart", t.chorusStart)}</div>
      <div>${field("Artistes comparables", "comparables", t.comparables)}</div>
    </div>
    <label>Histoire du titre<textarea name="story">${esc(t.story)}</textarea></label>
    <h3>Liens</h3>
    <div class="grid two">
      ${["hyperfollow|HyperFollow", "spotify|Spotify", "deezer|Deezer", "apple|Apple Music", "youtube|YouTube", "tiktok|TikTok", "instagram|Instagram"]
        .map(s => { const [n, l] = s.split("|"); return `<div>${field(l, n, t[n], 'type="url" inputmode="url" placeholder="https://…"')}</div>`; }).join("")}
    </div>
    <details><summary>Score manuel (0-100, si pas encore de données)</summary>
      <div class="grid two">
        ${[["hook", "Accroche /25"], ["intention", "Intention /25"], ["conversion", "Conversion /20"], ["fit", "Adéquation playlist /15"], ["exploit", "Facilité d'exploitation /15"]]
          .map(([n, l]) => `<div>${field(l, "score_" + n, m[n], 'type="number" min="0" max="100" inputmode="numeric"')}</div>`).join("")}
      </div><p class="muted small">Dès que des clips testés ou des stats existent, le calcul réel remplace le manuel pour l'accroche, l'intention et la conversion.</p>
    </details>
    <div class="row"><button class="btn primary" type="submit">Enregistrer</button>
    <button class="btn ghost" type="button" data-action="cancel-edit">Annuler</button></div>
  </form>`;
}
function trackCard(t) {
  const s = scoreOf(t); const cal = C.calendarFor(t);
  const pitch = C.spotifyPitch(t); const caps = C.socialCaptions(t); const prompts = C.creativePrompts(t);
  const links = [["HyperFollow", t.hyperfollow], ["Spotify", t.spotify], ["Deezer", t.deezer], ["Apple", t.apple], ["YouTube", t.youtube], ["TikTok", t.tiktok], ["Instagram", t.instagram]].filter(([, u]) => u);
  return `<article class="card">
    <div class="row between"><div><h3 style="margin-top:0">${esc(t.title || "Sans titre")}</h3>
      <p class="muted small">${esc(t.artist)} · ${esc(t.status)}${t.releaseDate ? " · " + fmtDate(t.releaseDate) : " · pas de date"}</p></div>
      <div class="score">${s.total}<small class="muted" style="font-size:15px">/100</small></div></div>
    <div class="meter"><i style="width:${s.total}%"></i></div>
    <p class="small"><span class="badge ${s.total >= 75 ? "ok" : s.total >= 45 ? "warn" : ""}">${esc(s.verdict)}</span></p>
    <p class="muted small">Accroche ${s.parts.hook} · Intention ${s.parts.intention} · Conversion ${s.parts.conversion} · Adéquation ${s.parts.fit} · Exploitation ${s.parts.exploit}</p>
    ${(() => { const v = C.visibilityScore(t, state, todayISO()); return `<p class="small"><span class="badge ${v.total >= 55 ? "ok" : v.total >= 35 ? "warn" : ""}">🚀 Potentiel visibilité ${v.total}/100</span>
    <span class="muted">${esc(v.verdict)} · ${v.parts.map(p => esc(p.label) + " " + p.points + "/" + p.max).join(" · ")}</span></p>`; })()}
    <div class="chips" aria-label="État des liens du titre">${C.linkStatus(t).map(l =>
      `<span class="chip ${l.present ? "on" : "off"}">${l.present ? "✓" : "○"} ${esc(l.label)}</span>`).join("")}</div>
    ${(() => { const plan = C.trackProPlan(t, state, todayISO()); return `
    <p class="small"><span class="badge ${plan.completeness.percent >= 85 ? "ok" : plan.completeness.percent >= 55 ? "warn" : "bad"}">Fiche complétée à ${plan.completeness.percent} %</span>
    <span class="muted">${esc(plan.completeness.verdict)} · angle recommandé : <strong>${esc(plan.angle)}</strong> · ${esc(plan.phase.label)}, ${esc(plan.phase.cadence)}</span></p>
    <div class="meter small-meter"><i style="width:${plan.completeness.percent}%"></i></div>
    ${plan.completeness.missing.length ? `<details><summary>Ce qui manque exactement (${plan.completeness.missing.length})</summary>
      <ul class="reco-list">${plan.completeness.missing.map(m =>
        `<li><strong>${esc(m.label)}</strong> — ${esc(m.action)}</li>`).join("")}</ul>
      <button class="btn" data-action="goto" data-screen="connections">Compléter dans Connexions →</button></details>` : ""}
    <details><summary>Plan de mise en avant pro de ce titre</summary>
      <p class="muted small"><strong>Phase :</strong> ${esc(plan.phase.label)} · cadence ${esc(plan.phase.cadence)}. ${esc(plan.phase.detail)}</p>
      <p class="muted small"><strong>Plateformes prioritaires :</strong> ${plan.platforms.map(pl =>
        esc(pl.name) + " " + pl.weight + " % (" + esc(pl.time) + ")").join(" · ")}</p>
      <p class="muted small"><strong>Chaîne de conversion :</strong> ${plan.conversion.map(esc).join(" → ")}</p>
      <p class="muted small">${esc(plan.identity)}</p>
      <h3>Actions DistroKid</h3>
      ${plan.actions.map(a => `<div class="check"><span class="badge ${a.state === "fait" ? "ok" : a.state === "urgent" ? "bad" : "warn"}">${esc(a.state)}</span>
        <div style="flex:1"><strong>${esc(a.kind)}</strong><div class="muted small">${esc(a.label)}</div></div>
        <a class="btn" href="${esc(a.url)}" target="_blank" rel="noopener">Ouvrir</a></div>`).join("")}
      <button class="btn primary big-btn" data-action="visibility-track" data-id="${t.id}">Préparer le pack parfait de ce titre →</button>
    </details>`; })()}
    ${links.length ? `<div class="row">${links.map(([n, u]) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div>` : ""}
    <details><summary>Retrouver et partager les liens</summary>
      <p class="muted small">Un tap ouvre la recherche officielle de la plateforme sur ton titre : copie le vrai lien là-bas, puis colle-le dans Connexions, il se rangera tout seul.</p>
      <div class="grid links">${C.searchLinks(t).map(l =>
        `<a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("")}</div>
      <div class="row" style="margin-top:10px">
        <button class="btn primary" data-action="copy-pack" data-id="${t.id}">Copier le pack de liens</button>
        <button class="btn" data-action="share-pack" data-id="${t.id}">Partager le pack</button>
      </div>
    </details>
    ${cal.length ? `<details><summary>Calendrier de sortie et checklist</summary>
      ${cal.map(task => `<div class="check ${state.tasksDone[task.key] ? "done" : ""}">
        <input type="checkbox" data-task-key="${esc(task.key)}" ${state.tasksDone[task.key] ? "checked" : ""} aria-label="${esc(task.label)}">
        <div><div class="check-label"><strong>${task.offset === 0 ? "Jour J" : (task.offset < 0 ? "J" + task.offset : "J+" + task.offset)} · ${esc(task.label)}</strong>
        <span class="muted small"> — ${fmtDate(task.date)}</span></div>
        <div class="muted small">${esc(task.detail)}</div></div></div>`).join("")}
    </details>` : `<p class="muted small">Ajoute une date de sortie pour générer le calendrier J-28 → J+28.</p>`}
    <details><summary>Textes prêts à copier</summary>
      <h3>Pitch Spotify (${pitch.length}/500 caractères)</h3><pre class="copy">${esc(pitch)}</pre>
      <button class="btn" data-action="copy" data-copy-kind="pitch" data-id="${t.id}">Copier le pitch</button>
      <h3>Brief Deezer / Apple (pour le distributeur)</h3><pre class="copy">${esc(C.distributorBrief(t))}</pre>
      <button class="btn" data-action="copy" data-copy-kind="brief" data-id="${t.id}">Copier le brief</button>
      <h3>Message curateur</h3><pre class="copy">${esc(C.curatorMessage(t, null))}</pre>
      <button class="btn" data-action="copy" data-copy-kind="curator" data-id="${t.id}">Copier le message</button>
      <h3>Légendes sociales</h3>
      ${Object.entries(caps).map(([k, v]) => `<pre class="copy">${esc(v)}</pre>
        <button class="btn" data-action="copy" data-copy-kind="cap-${k}" data-id="${t.id}">Copier (${esc(k)})</button>`).join("")}
      <h3>Prompts image / animation</h3>
      <pre class="copy">${esc(prompts.chatgpt)}</pre>
      <button class="btn" data-action="copy" data-copy-kind="prompt-chatgpt" data-id="${t.id}">Copier prompt ChatGPT</button>
      <pre class="copy">${esc(prompts.loremotion)}</pre>
      <button class="btn" data-action="copy" data-copy-kind="prompt-loremotion" data-id="${t.id}">Copier prompt LoreMotion</button>
    </details>
    <div class="row" style="margin-top:12px">
      <button class="btn primary" data-action="edit-track" data-id="${t.id}">Modifier</button>
      <button class="btn danger" data-action="delete-track" data-id="${t.id}">Supprimer</button>
    </div>
  </article>`;
}
function renderTracks() {
  const result = C.catalogQuery(state, {
    query: trackQuery, artist: trackArtist, status: trackFilter,
    sort: trackSort, limit: trackLimit, offset: 0
  }, todayISO());
  const list = result.items.map(x => x.track);
  $("#screen-tracks").innerHTML = `
    <h1>Titres</h1>
    <p class="muted">Ton catalogue DistroKid complet : recherche instantanée, filtres par artiste, tri par potentiel de visibilité. Affichage limité pour rester fluide sur ton téléphone.</p>
    <label>Rechercher<input id="track-search" type="search" value="${esc(trackQuery)}" placeholder="Titre, artiste, genre, ISRC, UPC…"></label>
    <div class="grid two">
      <div>${selectField("Filtrer par artiste", "track-artist", trackArtist, ["Tous", ...result.artists])}</div>
      <div>${selectField("Filtrer par statut", "track-filter", trackFilter, ["Tous", ...TRACK_STATUSES])}</div>
      <div><label>Trier<select id="track-sort">
        <option value="score" ${trackSort === "score" ? "selected" : ""}>Potentiel de visibilité</option>
        <option value="date" ${trackSort === "date" ? "selected" : ""}>Date de sortie récente</option>
        <option value="title" ${trackSort === "title" ? "selected" : ""}>Titre A → Z</option>
      </select></label></div>
    </div>
    <p class="muted small">${result.total} titre(s) trouvé(s) · ${list.length} affiché(s) sur ${state.tracks.length} au catalogue.</p>
    <div class="row" style="margin-top:12px"><button class="btn primary" data-action="new-track">+ Nouveau titre</button>
    <button class="btn" data-action="goto" data-screen="visibility">🚀 Top à pousser</button></div>
    ${editingTrack ? trackForm(trackById(editingTrack) || blankTrack({ id: editingTrack })) : ""}
    ${list.length ? list.map(trackCard).join("") : `<div class="empty">Aucun titre ne correspond.</div>`}
    ${result.total > list.length ? `<button class="btn primary big-btn" data-action="more-tracks">Afficher 30 titres de plus (${result.total - list.length} restants)</button>` : ""}`;
  $("#track-search").addEventListener("input", e => { trackQuery = e.target.value; trackLimit = 30; renderTracks(); const i = $("#track-search"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); });
  $('select[name="track-filter"]').addEventListener("change", e => { trackFilter = e.target.value; trackLimit = 30; renderTracks(); });
  $('select[name="track-artist"]').addEventListener("change", e => { trackArtist = e.target.value; trackLimit = 30; renderTracks(); });
  $("#track-sort").addEventListener("change", e => { trackSort = e.target.value; trackLimit = 30; renderTracks(); });
}

/* ---------- Contenu ---------- */
function blankContent(patch) {
  return Object.assign({ id: uid(), trackId: state.tracks[0]?.id || "", title: "", hook: HOOKS[0],
    platform: "TikTok", date: "", status: "Idée", url: "", views: "", shares: "", saves: "",
    comments: "", clicks: "", followers: "", retention: "" }, patch || {});
}
function contentForm(c) {
  return `<form class="card" data-form="content" data-id="${c.id}"><h3>${c.title ? "Modifier le clip" : "Nouveau clip"}</h3>
    <label>Titre concerné<select name="trackId">${state.tracks.map(t =>
      `<option value="${t.id}" ${t.id === c.trackId ? "selected" : ""}>${esc(t.title || "Sans titre")}</option>`).join("")}</select></label>
    ${field("Nom / idée du clip", "title", c.title)}
    <div class="grid two">
      <div>${selectField("Format d'accroche", "hook", c.hook, HOOKS)}</div>
      <div>${selectField("Plateforme", "platform", c.platform, CONTENT_PLATFORMS)}</div>
      <div>${field("Date prévue", "date", c.date, 'type="date"')}</div>
      <div>${selectField("Statut", "status", c.status, CONTENT_STATUSES)}</div>
    </div>
    ${field("URL publiée", "url", c.url, 'type="url" inputmode="url" placeholder="https://…"')}
    <h3>Résultats</h3>
    <div class="grid two">
      ${[["views", "Vues"], ["shares", "Partages"], ["saves", "Enregistrements"], ["comments", "Commentaires"],
         ["clicks", "Clics / pré-saves"], ["followers", "Abonnés gagnés"], ["retention", "Rétention moyenne %"]]
        .map(([n, l]) => `<div>${field(l, n, c[n], 'type="number" min="0" inputmode="numeric"')}</div>`).join("")}
    </div>
    <div class="row"><button class="btn primary" type="submit">Enregistrer</button>
    <button class="btn ghost" type="button" data-action="cancel-edit">Annuler</button></div></form>`;
}
function renderContent() {
  const winners = {};
  for (const t of state.tracks) {
    const tested = state.contents.filter(c => c.trackId === t.id && C.num(c.views) > 0);
    if (tested.length) winners[t.id] = tested.reduce((a, b) => C.extractScore(b) > C.extractScore(a) ? b : a).id;
  }
  $("#screen-content").innerHTML = `
    <h1>Contenu</h1>
    <p class="muted">3 extraits testés par titre : refrain immédiat, phrase-histoire, performance. Le score désigne le gagnant, pas seulement les vues.</p>
    <div class="row"><button class="btn primary" data-action="new-content">+ Nouveau clip</button>
    <a class="btn" href="https://www.tiktok.com/" target="_blank" rel="noopener">TikTok</a>
    <a class="btn" href="https://www.instagram.com/" target="_blank" rel="noopener">Instagram</a>
    <a class="btn" href="https://studio.youtube.com/" target="_blank" rel="noopener">YouTube Studio</a></div>
    ${editingContent ? contentForm(state.contents.find(c => c.id === editingContent) || blankContent({ id: editingContent })) : ""}
    ${state.contents.length ? state.contents.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map(c => {
      const t = trackById(c.trackId); const score = C.extractScore(c);
      const isWinner = winners[c.trackId] === c.id;
      return `<article class="card ${isWinner ? "hero" : ""}">
        <div class="row between"><div><h3 style="margin-top:0">${esc(c.title || c.hook)}</h3>
        <p class="muted small">${esc(t?.title || "Titre supprimé")} · ${esc(c.hook)} · ${esc(c.platform)} · ${esc(c.status)}${c.date ? " · " + fmtDate(c.date) : ""}</p></div>
        <div class="score">${score}<small class="muted" style="font-size:15px">/100</small></div></div>
        ${isWinner ? `<span class="badge ok">★ Extrait gagnant : à décliner</span>` : ""}
        <p class="muted small">Vues ${esc(c.views || 0)} · Partages ${esc(c.shares || 0)} · Saves ${esc(c.saves || 0)} · Commentaires ${esc(c.comments || 0)} · Clics ${esc(c.clicks || 0)} · Abonnés +${esc(c.followers || 0)}${c.retention ? " · Rétention " + esc(c.retention) + " %" : ""}</p>
        <div class="row">
          ${c.url ? `<a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener">Voir le clip</a>` : ""}
          <button class="btn primary" data-action="edit-content" data-id="${c.id}">Modifier</button>
          <button class="btn danger" data-action="delete-content" data-id="${c.id}">Supprimer</button>
        </div></article>`;
    }).join("") : `<div class="empty">Aucun clip pour l'instant. Crée les 3 extraits tests de ton titre prioritaire.</div>`}`;
}

/* ---------- Playlists ---------- */
function blankCurator(patch) {
  return Object.assign({ id: uid(), kind: "curateur", name: "", playlist: "", platform: "Spotify",
    genre: "", contact: "", status: "À contacter", sentDate: "", followDate: "", replyDate: "", result: "" }, patch || {});
}
function curatorForm(c) {
  return `<form class="card" data-form="curator" data-id="${c.id}"><h3>${c.name ? "Modifier" : "Nouveau curateur / playlist"}</h3>
    <div class="grid two">
      <div>${selectField("Type", "kind", c.kind, ["curateur", "personnelle"])}</div>
      <div>${selectField("Plateforme", "platform", c.platform, STAT_PLATFORMS)}</div>
    </div>
    ${field("Nom du curateur", "name", c.name)}
    ${field("Nom de la playlist", "playlist", c.playlist)}
    ${field("Genre / ambiance", "genre", c.genre)}
    ${field("Contact public ou URL", "contact", c.contact)}
    ${selectField("Statut", "status", c.status, [...CURATOR_STATUSES, "À créer"])}
    <div class="grid two">
      <div>${field("Date d'envoi", "sentDate", c.sentDate, 'type="date"')}</div>
      <div>${field("Date de relance", "followDate", c.followDate, 'type="date"')}</div>
      <div>${field("Date de réponse", "replyDate", c.replyDate, 'type="date"')}</div>
    </div>
    <label>Résultat / notes<textarea name="result">${esc(c.result)}</textarea></label>
    <div class="row"><button class="btn primary" type="submit">Enregistrer</button>
    <button class="btn ghost" type="button" data-action="cancel-edit">Annuler</button></div></form>`;
}
function renderPlaylists() {
  const top = state.tracks.slice().sort((a, b) => scoreOf(b).total - scoreOf(a).total)[0];
  $("#screen-playlists").innerHTML = `
    <h1>Playlists</h1>
    <div class="card"><strong>⚠ Règle de sécurité</strong>
      <p class="muted">Aucun placement payé garanti, aucun échange de streams, aucun swap. Maximum 5 curateurs ciblés par semaine, une seule relance après 7 jours, puis on arrête.</p></div>
    <div class="row"><button class="btn primary" data-action="new-curator">+ Curateur / playlist</button></div>
    ${editingCurator ? curatorForm(state.curators.find(c => c.id === editingCurator) || blankCurator({ id: editingCurator })) : ""}
    ${state.curators.map(c => `<article class="card">
      <div class="row between"><h3 style="margin-top:0">${esc(c.playlist || c.name || "Sans nom")}</h3>
      <span class="badge ${c.status === "Ajouté" ? "ok" : c.status === "Refusé" ? "bad" : "warn"}">${esc(c.status)}</span></div>
      <p class="muted small">${c.kind === "personnelle" ? "Ma playlist" : "Curateur : " + esc(c.name || "—")} · ${esc(c.platform)}${c.genre ? " · " + esc(c.genre) : ""}</p>
      ${c.contact ? `<p class="small">Contact : ${/^https?:/.test(c.contact) ? `<a href="${esc(c.contact)}" target="_blank" rel="noopener">${esc(c.contact)}</a>` : esc(c.contact)}</p>` : ""}
      <p class="muted small">${c.sentDate ? "Envoyé " + fmtDate(c.sentDate) + " · " : ""}${c.followDate ? "Relance " + fmtDate(c.followDate) + " · " : ""}${c.replyDate ? "Réponse " + fmtDate(c.replyDate) : ""}</p>
      ${c.result ? `<p class="small">${esc(c.result)}</p>` : ""}
      <div class="row">
        ${top && c.kind !== "personnelle" ? `<button class="btn" data-action="copy-curator" data-id="${c.id}">Copier le message pour « ${esc(top.title)} »</button>` : ""}
        <button class="btn primary" data-action="edit-curator" data-id="${c.id}">Modifier</button>
        <button class="btn danger" data-action="delete-curator" data-id="${c.id}">Supprimer</button>
      </div></article>`).join("") || `<div class="empty">Aucune playlist suivie.</div>`}`;
}

/* ---------- Stats ---------- */
function blankStat(patch) {
  return Object.assign({ id: uid(), trackId: statsTrackId || state.tracks[0]?.id || "", platform: "Spotify",
    date: todayISO(), streams: "", listeners: "", saves: "", playlistAdds: "", followers: "", shares: "", completion: "" }, patch || {});
}
function statForm(s) {
  return `<form class="card" data-form="stat" data-id="${s.id}"><h3>Relevé de statistiques</h3>
    <label>Titre<select name="trackId">${state.tracks.map(t =>
      `<option value="${t.id}" ${t.id === s.trackId ? "selected" : ""}>${esc(t.title || "Sans titre")}</option>`).join("")}</select></label>
    <div class="grid two">
      <div>${selectField("Plateforme", "platform", s.platform, STAT_PLATFORMS)}</div>
      <div>${field("Date du relevé", "date", s.date, 'type="date"')}</div>
      ${[["streams", "Écoutes"], ["listeners", "Auditeurs"], ["saves", "Saves"], ["playlistAdds", "Ajouts playlist"],
         ["followers", "Abonnés gagnés"], ["shares", "Partages"], ["completion", "Complétion %"]]
        .map(([n, l]) => `<div>${field(l, n, s[n], 'type="number" min="0" inputmode="numeric"')}</div>`).join("")}
    </div>
    <div class="row"><button class="btn primary" type="submit">Enregistrer</button>
    <button class="btn ghost" type="button" data-action="cancel-edit">Annuler</button></div></form>`;
}
function renderStats() {
  if (!statsTrackId && state.tracks[0]) statsTrackId = state.tracks[0].id;
  const t = trackById(statsTrackId);
  const mine = state.stats.filter(s => s.trackId === statsTrackId).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const latestByTrack = state.tracks.map(tr => state.stats.filter(s => s.trackId === tr.id)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]).filter(Boolean);
  const medStreams = C.median(latestByTrack.map(s => C.num(s.streams)));
  const medSaveRate = C.median(latestByTrack.filter(s => C.num(s.listeners) > 0).map(s => C.num(s.saves) / C.num(s.listeners)));
  const maxStreams = Math.max(1, ...mine.map(s => C.num(s.streams)));
  const ranked = state.tracks.map(tr => ({ tr, s: scoreOf(tr) })).sort((a, b) => b.s.total - a.s.total);
  $("#screen-stats").innerHTML = `
    <h1>Stats</h1>
    <p class="muted">Un relevé par semaine suffit : Spotify for Artists, Deezer, Apple, YouTube. Le score compare chaque titre à la médiane de ton catalogue.</p>
    <label>Titre à analyser<select id="stats-track">${state.tracks.map(tr =>
      `<option value="${tr.id}" ${tr.id === statsTrackId ? "selected" : ""}>${esc(tr.title || "Sans titre")}</option>`).join("")}</select></label>
    <div class="row" style="margin-top:12px"><button class="btn primary" data-action="new-stat">+ Ajouter un relevé</button></div>
    ${editingStat ? statForm(state.stats.find(s => s.id === editingStat) || blankStat({ id: editingStat })) : ""}
    ${t ? `<article class="card hero"><div class="row between">
      <div><h3 style="margin-top:0">${esc(t.title)}</h3><p class="muted small">${esc(scoreOf(t).verdict)}</p></div>
      <div class="score">${scoreOf(t).total}<small class="muted" style="font-size:15px">/100</small></div></div>
      <div class="meter"><i style="width:${scoreOf(t).total}%"></i></div>
      <p class="muted small">Accroche ${scoreOf(t).parts.hook}/100 ×25 · Intention ${scoreOf(t).parts.intention}/100 ×25 · Conversion ${scoreOf(t).parts.conversion}/100 ×20 · Adéquation ${scoreOf(t).parts.fit}/100 ×15 · Exploitation ${scoreOf(t).parts.exploit}/100 ×15</p>
      <p class="small">Médiane catalogue : ${Math.round(medStreams)} écoutes · taux de saves médian ${(medSaveRate * 100).toFixed(1)} % des auditeurs.</p>
      ${mine.length ? `<div class="chart" role="img" aria-label="Évolution des écoutes">
        ${mine.map(s => `<div class="bar"><span>${C.num(s.streams)}</span>
          <i style="height:${Math.max(4, C.num(s.streams) / maxStreams * 84)}px"></i>
          <span>${esc(String(s.date).slice(5))}<br>${esc(s.platform)}</span></div>`).join("")}</div>
      <div class="table-wrap"><table><thead><tr><th>Date</th><th>Plateforme</th><th>Écoutes</th><th>Auditeurs</th><th>Saves</th><th>Playlists</th><th></th></tr></thead>
      <tbody>${mine.slice().reverse().map(s => `<tr><td>${esc(s.date)}</td><td>${esc(s.platform)}</td><td>${esc(s.streams || 0)}</td>
        <td>${esc(s.listeners || 0)}</td><td>${esc(s.saves || 0)}</td><td>${esc(s.playlistAdds || 0)}</td>
        <td><button class="btn ghost" data-action="edit-stat" data-id="${s.id}">✎</button>
        <button class="btn ghost" data-action="delete-stat" data-id="${s.id}">✕</button></td></tr>`).join("")}</tbody></table></div>`
      : `<p class="muted">Aucun relevé pour ce titre. Ajoute les chiffres de Spotify for Artists pour activer le score réel.</p>`}
    </article>` : ""}
    <h2>Classement du catalogue</h2>
    ${ranked.map(({ tr, s }, i) => `<article class="card"><div class="row between">
      <div><strong>${i + 1}. ${esc(tr.title || "Sans titre")}</strong>
      <p class="muted small">${esc(s.verdict)}${s.hasStats ? "" : " · pas encore de stats"}${s.tested ? " · " + s.tested + " extrait(s) testé(s)" : ""}</p></div>
      <div class="score" style="font-size:30px">${s.total}</div></div></article>`).join("")}
    <div class="card"><h3 style="margin-top:0">Recommandation</h3><p class="muted">
      ${ranked[0] && ranked[0].s.total >= 75 ? `Pousse « ${esc(ranked[0].tr.title)} » pendant 14 jours : décline l'extrait gagnant, 5 curateurs ciblés, mise à jour des playlists.`
        : ranked[0] ? `« ${esc(ranked[0].tr.title)} » est ton meilleur candidat actuel. Teste ses 3 extraits, ajoute un relevé de stats, puis décide avec le score.`
        : "Ajoute un titre pour commencer."}</p></div>`;
  $("#stats-track").addEventListener("change", e => { statsTrackId = e.target.value; renderStats(); });
}

/* ---------- Pilotage V2 : analyse autonome + actions ---------- */
function renderPilotage() {
  const today = todayISO();
  const health = C.healthScore(state, today);
  const diags = C.diagnostics(state, today);
  const nba = C.nextBestAction(state, today);
  const reco = C.recommendations(state, today);
  const top = C.priorityTrack(state);
  if (!state.hookTrackId && top) state.hookTrackId = top.track.id;
  const hookTrack = trackById(state.hookTrackId) || (top && top.track) || state.tracks[0];
  const hooks = hookTrack ? C.hookLab(hookTrack, state.hookSeed || 0) : [];
  const planTrack = top ? top.track : null;
  const plan = state.plan28 && planTrack && state.plan28.trackId === planTrack.id
    ? C.plan28(state, planTrack, state.plan28.startDate) : [];
  const planDone = plan.filter(s => state.tasksDone[s.key]).length;
  $("#screen-pilotage").innerHTML = `
    <h1>Pilotage <span class="version-badge">V5</span></h1>
    <p class="muted">Analyse automatique de tes données réelles. Aucun chiffre inventé : si une donnée manque, l'application te dit exactement quoi saisir.</p>
    <article class="card hero">
      <div class="row between"><div><span class="badge">Score de santé</span>
      <h3 style="margin-bottom:2px">${esc(health.verdict)}</h3></div>
      <div class="score">${health.total}<small class="muted" style="font-size:16px">/100</small></div></div>
      <div class="meter"><i style="width:${health.total}%"></i></div>
      ${health.parts.map(p => `<div class="health-part">
        <div class="row between"><strong>${esc(p.label)}</strong><span class="badge ${p.points >= p.max * .8 ? "ok" : p.points >= p.max * .4 ? "warn" : "bad"}">${p.points}/${p.max}</span></div>
        <div class="meter small-meter"><i style="width:${p.max ? p.points / p.max * 100 : 0}%"></i></div>
        <p class="muted small" style="margin:2px 0 0">${esc(p.detail)}</p></div>`).join("")}
    </article>
    <article class="card hero">
      <span class="badge warn">Prochaine meilleure action</span>
      <h3>${esc(nba.title)}</h3><p class="muted">${esc(nba.detail)}</p>
      <button class="btn primary big-btn" data-action="goto" data-screen="${esc(nba.screen)}">${esc(nba.cta)} →</button>
    </article>
    <h2>Recommandations</h2>
    <article class="card">
      ${reco.push ? `<h3 style="margin-top:0">Titre à pousser : « ${esc(reco.push.title)} » <span class="badge">${reco.push.score}/100</span></h3>
        <p class="muted small">${esc(reco.push.verdict)}</p>
        <ul class="reco-list">${reco.push.reasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>`
        : `<p class="muted">Ajoute un titre actif pour obtenir une recommandation.</p>`}
      ${reco.winner ? `<p><span class="badge ok">★ Extrait gagnant</span> « ${esc(reco.winner.title)} »
        (${esc(reco.winner.hook)} · ${esc(reco.winner.platform)}) — <strong>${reco.winner.score}/100</strong>
        sur « ${esc(reco.winner.trackTitle)} ».</p>`
        : `<p class="muted">Aucun extrait gagnant pour l'instant : aucun clip avec des vues saisies.</p>`}
      ${reco.redo.length ? `<h3>À refaire / décliner</h3><ul class="reco-list">${reco.redo.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
      ${reco.stop.length ? `<h3>À arrêter / mettre en réserve</h3><ul class="reco-list">${reco.stop.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
      ${reco.missingData.length ? `<h3>Pas assez de données : saisis d'abord</h3>
        <ul class="reco-list">${reco.missingData.map(r => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
    </article>
    <h2>Diagnostic des manques</h2>
    ${diags.length ? diags.map(d => `<article class="card diag">
      <span class="badge ${d.severity === "haute" ? "bad" : d.severity === "moyenne" ? "warn" : ""}">${esc(d.severity)}</span>
      <h3>${esc(d.title)}</h3><p class="muted">${esc(d.detail)}</p>
      <button class="btn" data-action="goto" data-screen="${esc(d.screen)}">Corriger →</button>
    </article>`).join("") : `<div class="empty">Aucun manque détecté. Continue le plan 28 jours.</div>`}
    <h2>Hook Lab — accroches de clips</h2>
    <article class="card">
      <label>Titre concerné<select id="hook-track">${state.tracks.map(t =>
        `<option value="${t.id}" ${hookTrack && t.id === hookTrack.id ? "selected" : ""}>${esc(t.title || "Sans titre")}</option>`).join("")}</select></label>
      <p class="muted small">6 formules adaptées au titre, à son ambiance et à son histoire. Régénère jusqu'à trouver celle qui te plaît, copie, colle en première seconde du clip.</p>
      <button class="btn primary big-btn" data-action="regen-hooks">↻ Régénérer les accroches</button>
      <div id="hook-list">
      ${hooks.map((h, i) => `<div class="hook-card">
        <span class="badge">${esc(h.type)}</span>
        <p class="hook-text">${esc(h.text)}</p>
        <button class="btn" data-action="copy-hook" data-index="${i}">Copier cette accroche</button>
      </div>`).join("")}
      </div>
    </article>
    <h2>Plan 28 jours${planTrack ? " — « " + esc(planTrack.title || "") + " »" : ""}</h2>
    <article class="card">
      ${planTrack ? (plan.length ? `
        <div class="row between"><strong>Avancement : ${planDone}/${plan.length}</strong>
        <span class="badge ${planDone === plan.length ? "ok" : "warn"}">${Math.round(planDone / plan.length * 100)} %</span></div>
        <div class="meter"><i style="width:${planDone / plan.length * 100}%"></i></div>
        <p class="muted small">Plan démarré le ${fmtDate(state.plan28.startDate)}. Coche chaque action faite : c'est sauvegardé sur ton téléphone${session() ? " et dans ta synchro" : ""}.</p>
        ${plan.map(s => `<div class="check plan-check ${state.tasksDone[s.key] ? "done" : ""}">
          <input type="checkbox" data-plan-key="${esc(s.key)}" ${state.tasksDone[s.key] ? "checked" : ""} aria-label="${esc(s.label)}">
          <div><div class="check-label"><strong>${s.offset === 0 ? "Jour 0" : "J+" + s.offset} · ${esc(s.label)}</strong>
          <span class="muted small"> — ${fmtDate(s.date)}</span></div>
          <div class="muted small">${esc(s.detail)}</div></div></div>`).join("")}
        <button class="btn ghost" data-action="restart-plan">Recommencer le plan à aujourd'hui</button>`
      : `<p class="muted">Un plan daté de 28 jours pour ton titre prioritaire, généré depuis son état réel (liens, clips testés, curateurs).</p>
        <button class="btn primary big-btn" data-action="start-plan">▶ Démarrer le plan 28 jours</button>`)
      : `<p class="muted">Ajoute un titre actif pour générer le plan.</p>`}
    </article>`;
  const sel = $("#hook-track");
  if (sel) sel.addEventListener("change", e => {
    state.hookTrackId = e.target.value; save(); renderPilotage();
    toast("Accroches adaptées à « " + (trackById(e.target.value)?.title || "") + " » ✓");
  });
}

/* ---------- Connexions V3 : DistroKid + plateformes, liens qui se rangent ---------- */
function linkChips(t) {
  return `<div class="chips" aria-label="État des liens du titre">${C.linkStatus(t).map(l =>
    `<span class="chip ${l.present ? "on" : "off"}">${l.present ? "✓" : "○"} ${esc(l.label)}</span>`).join("")}</div>`;
}
function renderConnections() {
  if (!connectionsTrackId || !trackById(connectionsTrackId)) {
    const top = C.priorityTrack(state);
    connectionsTrackId = top ? top.track.id : (state.tracks[0] ? state.tracks[0].id : "");
  }
  const t = trackById(connectionsTrackId);
  const accounts = state.artistAccounts || {};
  const claimed = ARTIST_ACCOUNTS.filter(([k]) => accounts[k]).length;
  $("#screen-connections").innerHTML = `
    <h1>Connexions <span class="version-badge">V5</span></h1>
    <p class="muted">Tout est relié à DistroKid et à tes plateformes par des boutons directs officiels.
    DistroKid ne propose pas de connexion automatique aux applications : tu te connectes sur leur site,
    <strong>aucun mot de passe n'est demandé ni stocké ici</strong>. Copie un lien là-bas, colle-le ci-dessous, il se range tout seul.</p>
    <article class="card hero">
      <h3 style="margin-top:0">DistroKid — un tap</h3>
      <div class="grid links">${DISTROKID_LINKS.map(([n, u]) =>
        `<a class="btn big-btn" href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div>
      <p class="muted small">Playlist Spotlight et Wheel of Playlist sont dans les outils promo DistroKid (Goodies).</p>
    </article>
    <article class="card">
      <h3 style="margin-top:0">Mes comptes artistes — un tap</h3>
      <div class="grid links">${ARTIST_LINKS.map(([n, u]) =>
        `<a class="btn big-btn" href="${u}" target="_blank" rel="noopener">${esc(n)}</a>`).join("")}</div>
    </article>
    <article class="card hero">
      <h3 style="margin-top:0">📋 Coller un lien, tout se range</h3>
      <p class="muted small">Colle un lien HyperFollow, Spotify, Deezer, Apple, YouTube, TikTok ou Instagram —
      ou plusieurs d'un coup, un par ligne. La plateforme est détectée automatiquement et le lien est enregistré dans le bon champ du titre.</p>
      <label>Titre concerné<select id="paste-track">${state.tracks.map(tr =>
        `<option value="${tr.id}" ${t && tr.id === t.id ? "selected" : ""}>${esc(tr.title || "Sans titre")} — ${esc(tr.artist || "")}</option>`).join("")}</select></label>
      ${t ? linkChips(t) : ""}
      <label>Lien(s) à ranger<textarea id="paste-links" rows="4" inputmode="url"
        placeholder="Colle ici, par exemple :&#10;https://distrokid.com/hyperfollow/…&#10;https://open.spotify.com/track/…"></textarea></label>
      <button class="btn primary big-btn" data-action="paste-links">Ranger les liens ✓</button>
      <div id="paste-result">${lastPasteHtml}</div>
    </article>
    ${t ? `<article class="card">
      <h3 style="margin-top:0">Retrouver « ${esc(t.title || "Sans titre")} » sur les plateformes</h3>
      <p class="muted small">Recherche officielle artiste + titre en un tap. Copie le vrai lien du titre là-bas, puis colle-le ci-dessus.</p>
      <div class="grid links">${C.searchLinks(t).map(l =>
        `<a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("")}</div>
      <div class="row" style="margin-top:10px">
        <button class="btn primary" data-action="copy-pack" data-id="${t.id}">Copier le pack de liens</button>
        <button class="btn" data-action="share-pack" data-id="${t.id}">Partager le pack</button>
      </div>
    </article>` : `<div class="empty">Ajoute d'abord un titre dans Titres.</div>`}
    <article class="card">
      <div class="row between"><h3 style="margin-top:0">Comptes artistes à réclamer</h3>
      <span class="badge ${claimed === ARTIST_ACCOUNTS.length ? "ok" : "warn"}">${claimed}/${ARTIST_ACCOUNTS.length}</span></div>
      <div class="meter"><i style="width:${claimed / ARTIST_ACCOUNTS.length * 100}%"></i></div>
      ${ARTIST_ACCOUNTS.map(([k, label, url, detail]) => `
        <div class="check plan-check ${accounts[k] ? "done" : ""}">
          <input type="checkbox" data-account-key="${k}" ${accounts[k] ? "checked" : ""} aria-label="${esc(label)}">
          <div style="flex:1"><div class="check-label"><strong>${esc(label)}</strong></div>
          <div class="muted small">${esc(detail)}</div></div>
          <a class="btn" href="${url}" target="_blank" rel="noopener">Ouvrir</a>
        </div>`).join("")}
      <p class="muted small">Coche quand le compte est réclamé : c'est sauvegardé sur ton téléphone${session() ? " et dans ta synchro" : ""}.</p>
    </article>`;
  const sel = $("#paste-track");
  if (sel) sel.addEventListener("change", e => {
    connectionsTrackId = e.target.value; lastPasteHtml = ""; renderConnections();
    toast("Liens à ranger pour « " + (trackById(e.target.value)?.title || "") + " »");
  });
}
async function sharePack(t) {
  const pack = C.linkPack(t);
  if (!pack) return toast("Aucun lien connu pour « " + (t.title || "") + " » : colle d'abord un lien ci-dessus.");
  if (navigator.share) {
    try { await navigator.share({ title: "« " + (t.title || "") + " » — " + (t.artist || ""), text: pack }); toast("Pack partagé ✓"); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  copyText(pack, "Pack de liens");
}

/* ---------- Moteur de visibilité V5/V6 · Méthode des pros ---------- */
function renderVisibility() {
  const today = todayISO();
  const dash = C.visibilityDashboard(state, today);
  const ranked = C.rankedCatalog(state, today);
  if (!state.visibilityTrackId || !trackById(state.visibilityTrackId))
    state.visibilityTrackId = ranked[0] ? ranked[0].track.id : (state.tracks[0] ? state.tracks[0].id : "");
  const selected = trackById(state.visibilityTrackId);
  const pack = selected ? C.contentPack(selected, state.contentSeed || 0) : null;
  const calendar = C.publicationCalendar(state, today, 7);
  const learning = C.learningInsights(state);
  const queue = C.distrokidQueue(state, today);
  const maxWeek = Math.max(1, ...dash.week.map(d => d.views));
  const done = state.visibilityDone || {};
  $("#screen-visibility").innerHTML = `
    <h1>Moteur de visibilité <span class="version-badge">V6</span></h1>
    <p class="muted">L'application gère le catalogue, classe les titres, prépare le contenu, planifie la semaine et apprend de tes résultats.
    <strong>Rien n'est publié sans ta validation</strong> : chaque pack se copie, s'ouvre dans l'application cible, et c'est ton tap qui publie.</p>

    <h2>Tableau de bord visibilité</h2>
    <div class="grid two">
      <article class="card stat-card"><span class="badge">Catalogue</span><div class="score">${dash.tracks}</div>
        <p class="muted small">titres · ${dash.artists} artiste(s)</p></article>
      <article class="card stat-card"><span class="badge">Vues suivies</span><div class="score">${dash.totalViews}</div>
        <p class="muted small">${dash.publishedClips} clip(s) publié(s)/testé(s) · vues saisies ou importées</p></article>
      <article class="card stat-card"><span class="badge">Liens complets</span><div class="score">${dash.linkRate}<small class="muted" style="font-size:16px">%</small></div>
        <p class="muted small">${dash.linkPresent}/${dash.linkTotal} liens plateformes présents</p>
        <div class="meter"><i style="width:${dash.linkRate}%"></i></div></article>
      <article class="card stat-card"><span class="badge">Semaine</span><div class="score">${dash.calendarDone}/${dash.calendarTotal}</div>
        <p class="muted small">publications du calendrier cochées faites</p>
        <div class="meter"><i style="width:${dash.calendarTotal ? dash.calendarDone / dash.calendarTotal * 100 : 0}%"></i></div></article>
    </div>
    ${CATALOG.baseline ? `<article class="card hero">
      <span class="badge">Repère DistroKid · ${esc(fmtDate(CATALOG.baseline.date))}</span>
      <h3 style="margin-top:6px">Baseline de visibilité du catalogue</h3>
      <p class="muted">${esc(CATALOG.baseline.label)} relevée dans ton compte, tous titres confondus :
      <strong>${CATALOG.baseline.days365.toLocaleString("fr-FR")}</strong> vues sur 365 jours ·
      <strong>${CATALOG.baseline.days90.toLocaleString("fr-FR")}</strong> sur 90 jours ·
      <strong>${CATALOG.baseline.days30.toLocaleString("fr-FR")}</strong> sur 30 jours ·
      <strong>${CATALOG.baseline.days7.toLocaleString("fr-FR")}</strong> sur 7 jours.</p>
      <p class="muted small">Plateforme dominante : ${esc(CATALOG.baseline.dominantPlatform)} ·
      pic de ${CATALOG.baseline.peakViews.toLocaleString("fr-FR")} vues la ${esc(CATALOG.baseline.peakWeek)}.
      Repère global daté, pas une statistique par titre : tes relevés saisis restent la référence pour décider.</p>
    </article>` : ""}
    <h2>Statistiques des pros — pourquoi ces réglages</h2>
    <article class="card">
      <p class="muted small">Le moteur est réglé sur les chiffres du marché, pas sur des impressions.
      Pondération appliquée : <strong>TikTok ${C.PRO_WEIGHTS["TikTok"]} % · YouTube Shorts ${C.PRO_WEIGHTS["YouTube Shorts"]} % · Instagram Reels ${C.PRO_WEIGHTS["Instagram Reels"]} %</strong>,
      horaires conseillés par plateforme, cadence selon la phase de sortie, angles pro en rotation.
      L'horaire compte moins que l'accroche et la rétention : ce sont des points de départ, l'app apprend ensuite de tes expériences.</p>
      <div class="table-wrap"><table><thead><tr><th>Statistique</th><th>Ce que l'app en fait</th><th>Source</th></tr></thead>
      <tbody>${C.PRO_STATS.map(x => `<tr><td>${esc(x.stat)}</td><td>${esc(x.lesson)}</td><td class="muted">${esc(x.source)}</td></tr>`).join("")}</tbody></table></div>
    </article>
    ${CATALOG.baseline ? `<article class="card hero">
      <h3 style="margin-top:0">Tes chiffres face aux pros</h3>
      ${C.proComparison(CATALOG.baseline).map(row => `<div class="health-part">
        <p style="margin:4px 0"><strong>Les pros :</strong> ${esc(row.pro)}</p>
        <p class="muted" style="margin:4px 0"><strong>Chez toi :</strong> ${esc(row.mine)}</p>
        <p style="margin:4px 0"><span class="badge warn">Réglage appliqué</span> ${esc(row.action)}</p></div>`).join("")}
    </article>
    <h2>Objectifs par palier</h2>
    <article class="card">
      ${C.proGoals(state, CATALOG.baseline).map(g => `<div class="health-part">
        <div class="row between"><strong>${esc(g.label)}</strong>
        <span class="badge ${g.reached ? "ok" : "warn"}">${g.current.toLocaleString("fr-FR")} / ${g.target.toLocaleString("fr-FR")} · ${g.percent} %</span></div>
        <div class="meter small-meter"><i style="width:${g.percent}%"></i></div>
        <p class="muted small" style="margin:2px 0 0">${esc(g.detail)}</p></div>`).join("")}
    </article>` : ""}

    <article class="card"><h3 style="margin-top:0">Vues suivies — 7 derniers jours</h3>
      <div class="chart" role="img" aria-label="Vues suivies des sept derniers jours">
      ${dash.week.map(d => `<div class="bar"><span>${d.views}</span>
        <i style="height:${Math.max(4, d.views / maxWeek * 84)}px"></i><span>${esc(d.date.slice(5))}</span></div>`).join("")}
      </div><p class="muted small">Basé uniquement sur les vues que tu saisis dans Contenu et les expériences ci-dessous.</p></article>

    <h2>Top à pousser</h2>
    ${dash.top.length ? dash.top.map(({ track, visibility }, i) => `<article class="card ${i === 0 ? "hero" : ""}">
      <div class="row between"><div><strong>${i + 1}. ${esc(track.title || "Sans titre")}</strong>
      <p class="muted small">${esc(track.artist || "")}${track.releaseDate ? " · " + fmtDate(track.releaseDate) : ""} · ${esc(visibility.verdict)}</p></div>
      <div class="score" style="font-size:32px">${visibility.total}<small class="muted" style="font-size:14px">/100</small></div></div>
      <div class="meter"><i style="width:${visibility.total}%"></i></div>
      <p class="muted small">${visibility.parts.map(p => esc(p.label) + " " + p.points + "/" + p.max + " (" + esc(p.detail) + ")").join(" · ")}</p>
      <button class="btn" data-action="visibility-track" data-id="${track.id}">Préparer le pack de ce titre</button>
    </article>`).join("") : `<div class="empty">Importe ton catalogue DistroKid dans Import / Sauvegarde pour activer le classement.</div>`}

    <h2>Machine à contenu réseaux</h2>
    <article class="card hero">
      <label>Titre à promouvoir<select id="visibility-track">${state.tracks.map(t =>
        `<option value="${t.id}" ${selected && t.id === selected.id ? "selected" : ""}>${esc(t.title || "Sans titre")} — ${esc(t.artist || "")}</option>`).join("")}</select></label>
      ${selected && pack ? `
      <p class="muted small">${esc(pack.validation)}</p>
      <button class="btn primary big-btn" data-action="regen-pack">↻ Régénérer le pack complet</button>
      <h3>3 accroches</h3>
      ${pack.hooks.map((h, i) => `<div class="hook-card"><span class="badge">${esc(h.type)}</span>
        <p class="hook-text">${esc(h.text)}</p>
        <button class="btn" data-action="copy-pack-part" data-part="hook-${i}">Copier l'accroche</button></div>`).join("")}
      ${[["tiktok", "TikTok", "https://www.tiktok.com/"], ["instagram", "Instagram Reels", "https://www.instagram.com/"],
         ["youtube", "YouTube Shorts", "https://studio.youtube.com/"]].map(([key, label, url]) => `
        <h3>Légende ${label}</h3><pre class="copy">${esc(pack.captions[key])}</pre>
        <div class="row"><button class="btn primary" data-action="copy-pack-part" data-part="caption-${key}">Copier la légende</button>
        <a class="btn" href="${url}" target="_blank" rel="noopener">Ouvrir ${label}</a></div>`).join("")}
      <h3>Prompt image ChatGPT</h3><pre class="copy">${esc(pack.prompts.chatgpt)}</pre>
      <div class="row"><button class="btn primary" data-action="copy-pack-part" data-part="prompt-chatgpt">Copier le prompt</button>
      <a class="btn" href="https://chatgpt.com/" target="_blank" rel="noopener">Ouvrir ChatGPT</a></div>
      <h3>Prompt animation LoreMotion</h3><pre class="copy">${esc(pack.prompts.loremotion)}</pre>
      <div class="row"><button class="btn primary" data-action="copy-pack-part" data-part="prompt-loremotion">Copier le prompt</button>
      <a class="btn" href="https://www.loremotion.com/" target="_blank" rel="noopener">Ouvrir LoreMotion</a></div>
      <p class="muted small">Lien intégré aux légendes : ${esc(pack.link)}</p>
      ${(() => { const checks = (state.packChecks || {})[selected.id] || {};
        const cl = C.packChecklist(selected, pack, checks); return `
      <h3>Checklist pack parfait <span class="badge ${cl.score === 100 ? "ok" : cl.score >= 70 ? "warn" : "bad"}">conformité ${cl.score} %</span></h3>
      <div class="meter"><i style="width:${cl.score}%"></i></div>
      <p class="muted small">${esc(cl.verdict)}. Les points vérifiables depuis le pack sont cochés automatiquement ;
      coche les autres quand c'est fait dans ton montage/publication : c'est sauvegardé par titre.</p>
      ${cl.items.map(item => `<div class="check plan-check ${item.done ? "done" : ""}">
        <input type="checkbox" data-pack-check="${esc(item.key)}" data-track-id="${selected.id}"
          ${item.done ? "checked" : ""} ${item.auto ? "disabled" : ""} aria-label="${esc(item.label)}">
        <div><div class="check-label"><strong>${esc(item.label)}</strong>${item.auto ? ' <span class="badge ok">auto ✓</span>' : ""}</div>
        <div class="muted small">${esc(item.detail)}</div></div></div>`).join("")}`; })()}`
      : `<p class="muted">Ajoute ou importe un titre pour générer un pack.</p>`}
    </article>

    <h2>Calendrier de publication — 7 jours</h2>
    <article class="card">
      <p class="muted small">Réglages pros : TikTok prioritaire (50 %), Shorts 30 %, Reels 20 %, horaires conseillés par plateforme, angles pro en rotation, jamais deux fois le même angle de suite.
      ${learning.measured >= 6 ? "Ajusté par tes expériences mesurées." : "Mode test 80/20 tant que les expériences sont peu nombreuses."}</p>
      ${calendar.length ? calendar.map(item => `<div class="check plan-check ${done[item.key] ? "done" : ""}">
        <input type="checkbox" data-visibility-key="${esc(item.key)}" ${done[item.key] ? "checked" : ""} aria-label="Publication faite ${esc(item.title)}">
        <div style="flex:1"><div class="check-label"><strong>${fmtDate(item.date)} · ${esc(item.platform)} · ${esc(item.time || "")}</strong></div>
        <div>« ${esc(item.title)} » — ${esc(item.artist)} · angle ${esc(item.angle)}</div>
        <div class="muted small">${esc(item.reason)} · ${esc(item.phase || "")} · cadence ${esc(item.cadence || "")}</div></div>
        <button class="btn" data-action="visibility-track" data-id="${item.trackId}">Pack</button>
      </div>`).join("") : `<p class="muted">Aucun titre actif à planifier.</p>`}
    </article>

    <h2>Apprentissage par expérience</h2>
    <article class="card">
      ${learning.lessons.length ? `<ul class="reco-list">${learning.lessons.map(l => `<li>${esc(l)}</li>`).join("")}</ul>`
        : `<p class="muted">Aucune leçon pour l'instant : publie, puis saisis les vues à J+1 et J+7. L'application déduira la meilleure plateforme, accroche, artiste et jour.</p>`}
      ${learning.protocol ? `<p><span class="badge warn">Test 80/20</span> ${esc(learning.protocol)}</p>` : ""}
      <p class="muted small">${learning.measured} expérience(s) mesurée(s). Les leçons ajustent le calendrier dès 3 mesures par catégorie.</p>
      <form data-form="experiment">
        <label>Titre<select name="trackId">${state.tracks.map(t =>
          `<option value="${t.id}" ${selected && t.id === selected.id ? "selected" : ""}>${esc(t.title || "Sans titre")} — ${esc(t.artist || "")}</option>`).join("")}</select></label>
        <div class="grid two">
          <div>${selectField("Plateforme", "platform", "TikTok", C.SOCIAL_PLATFORMS)}</div>
          <div>${selectField("Angle / formule d'accroche", "hookType", "Histoire du titre", [...C.PRO_ANGLES, ...C.CONTENT_ANGLES])}</div>
          <div>${field("Date de publication", "date", today, 'type="date"')}</div>
          <div>${field("Vues à J+1", "views1", "", 'type="number" min="0" inputmode="numeric"')}</div>
          <div>${field("Vues à J+7", "views7", "", 'type="number" min="0" inputmode="numeric"')}</div>
        </div>
        <button class="btn primary big-btn" type="submit">Enregistrer l'expérience</button>
      </form>
      ${(state.experiments || []).length ? `<h3>Journal d'expériences</h3>
        ${(state.experiments || []).slice().reverse().slice(0, 20).map(e => {
          const t = trackById(e.trackId);
          return `<div class="check"><div style="flex:1"><strong>« ${esc(t ? t.title : e.title || "Titre supprimé")} »</strong>
          <div class="muted small">${fmtDate(e.date)} · ${esc(e.platform)} · accroche ${esc(e.hookType)} · J+1 : ${esc(e.views1 || "—")} vues · J+7 : ${esc(e.views7 || "—")} vues</div></div>
          <button class="btn ghost" data-action="delete-experiment" data-id="${e.id}" aria-label="Supprimer l'expérience">✕</button></div>`;
        }).join("")}
        <button class="btn" data-action="export-experiments">Exporter les expériences et leçons</button>` : ""}
    </article>

    <h2>File d'actions DistroKid</h2>
    <article class="card">
      <p class="muted small">Actions promo générées depuis l'état réel du catalogue. Ouvre DistroKid, fais l'action, coche : c'est persisté.
      Aucun placement payé garanti, aucun faux stream.</p>
      ${queue.length ? queue.map(item => `<div class="check plan-check ${done[item.key] ? "done" : ""}">
        <input type="checkbox" data-visibility-key="${esc(item.key)}" ${done[item.key] ? "checked" : ""} aria-label="${esc(item.title)}">
        <div style="flex:1"><span class="badge">${esc(item.kind)}</span>
        <div class="check-label"><strong>${esc(item.title)}</strong></div>
        <div class="muted small">${esc(item.detail)}</div></div>
        <a class="btn" href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.cta)}</a>
      </div>`).join("") : `<p class="muted">Aucune action DistroKid en attente.</p>`}
    </article>`;
  const sel = $("#visibility-track");
  if (sel) sel.addEventListener("change", e => {
    state.visibilityTrackId = e.target.value; save(); renderVisibility();
    toast("Pack préparé pour « " + (trackById(e.target.value)?.title || "") + " » ✓");
  });
}

/* ---------- V6 : Autopilote — Pilote Autonome ---------- */
function autopilotKey(plan, platform) {
  return plan.date + "|" + (plan.focus ? plan.focus.track.id : "") + "|" + platform;
}
async function shareText(title, text) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); toast("Partagé ✓"); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  copyText(text, "Texte");
}
function renderAutopilot() {
  const today = todayISO();
  ensureV6(state);
  const plan = C.autopilotPlan(state, today);
  const learning = plan.learning;
  const ap = state.autopilot;
  /* Instantané du plan pour l'export / le résumé local, sans boucle de rendu. */
  if (plan.focus) {
    const snap = { date: today, focusTitle: plan.focus.track.title || "", artist: plan.focus.track.artist || "",
      angle: plan.angle.angle, angles: plan.angles, autoPublish: plan.autoPublish, journal: plan.journal,
      queue7: plan.queue7, publicationQueue: plan.publicationQueue.map(q =>
        ({ channel: q.channel, label: q.label, status: q.status, statusLabel: q.statusLabel, title: q.title, angle: q.angle })) };
    if (JSON.stringify(ap.lastPlan) !== JSON.stringify(snap)) { ap.lastPlan = snap; save(); }
  }
  const opps = C.opportunityPlan(state, today);
  const eco = C.economySummary(state.economy || []);
  const goals = CATALOG.baseline ? C.proGoals(state, CATALOG.baseline) : [];
  const channelUrl = { tiktok: "https://www.tiktok.com/", youtube: "https://studio.youtube.com/",
    instagram: "https://www.instagram.com/", facebook: "https://www.facebook.com/", threads: "https://www.threads.net/" };
  $("#screen-autopilot").innerHTML = `
    <h1>Autopilote <span class="version-badge">V6.1</span></h1>
    <p class="muted">Pilote autonome 100 % local : plan du jour, packs prêts, rotation, apprentissage,
    veille opportunités, pipeline Suno et économie — <strong>zéro token Muse, zéro serveur, 0 €</strong>.
    Aucun faux stream, aucun chiffre inventé.</p>

    <article class="card hero">
      <div class="row between"><div><span class="badge ${plan.autoPublish ? "ok" : "warn"}">
        Publication automatique : ${plan.autoPublish ? "ACTIVÉE" : "EN PAUSE"}</span>
      <h3 style="margin-top:6px">Publie tout automatiquement quand c'est possible</h3>
      <p class="muted small">Ton choix du 29 décembre. État réel des canaux : <strong>Instagram, Facebook et Threads
      sont connectés côté Muse</strong> (publication possible via Muse quand tu le demandes, minimum de tokens) ;
      <strong>TikTok et YouTube</strong> n'ont pas de connexion de publication gratuite active ici
      (API officielle avec autorisation de ton compte requise, à brancher plus tard) : publication manuelle en 1 tap.
      La PWA locale seule ne peut pas publier sans serveur ni clés, et <strong>aucune clé ni mot de passe
      n'est stocké dans l'app</strong>. Elle prépare, met en file et journalise.</p></div></div>
      <button class="btn ${plan.autoPublish ? "danger" : "primary"} big-btn" data-action="toggle-auto">
        ${plan.autoPublish ? "⏸ Pause immédiate du mode auto" : "▶ Réactiver la publication automatique"}</button>
    </article>

    ${plan.focus ? `
    <h2>Plan du jour — ${fmtDate(today)}</h2>
    <article class="card hero">
      <span class="badge">Titre focus du jour · score autopilote ${plan.focus.score}</span>
      <h3>« ${esc(plan.focus.track.title || "")} » <span class="muted">— ${esc(plan.focus.track.artist || "")}</span></h3>
      <p class="muted small">Angles du jour : <strong>${Object.entries(plan.angles || {}).map(([pf, a]) => esc(pf) + " « " + esc(a) + " »").join(" · ")}</strong> (${esc(plan.angle.reason)}) ·
      ${esc(plan.focus.track.status || "")}${plan.focus.track.releaseDate ? " · sortie " + fmtDate(plan.focus.track.releaseDate) : ""}</p>
      <ul class="reco-list">${plan.focus.reasons.map(r => `<li>${esc(r)}</li>`).join("")}</ul>
      ${plan.focus.track.hyperfollow ? `<p class="muted small">Lien réel : <a href="${esc(plan.focus.track.hyperfollow)}" target="_blank" rel="noopener">${esc(plan.focus.track.hyperfollow)}</a></p>` : ""}
    </article>

    <h2>3 packs prêts (TikTok 50 % · Shorts 30 % · Reels 20 %)</h2>
    ${plan.packs.map(pack => {
      const key = autopilotKey(plan, pack.platform);
      const validated = !!(ap.validated || {})[key], done = !!(ap.done || {})[key];
      return `<article class="card">
      <div class="row between"><strong>${esc(pack.platform)}${pack.weight ? " · " + pack.weight + " %" : ""}</strong>
      <span class="badge ${done ? "ok" : validated ? "warn" : ""}">${done ? "Fait ✓" : validated ? "Validé" : "À valider"}</span></div>
      ${pack.ok ? `
      <p class="muted small">Horaire conseillé : <strong>${esc(pack.time)}</strong> · angle ${esc(pack.angle)}</p>
      <h3>Accroche 3 secondes / texte à l'écran</h3><p class="hook-text">${esc(pack.onScreenText)}</p>
      <h3>Légende prête</h3><pre class="copy">${esc(pack.caption)}</pre>
      <p class="muted small">Mots-clés : ${esc(pack.keywords.join(" · "))}<br>Hashtags : ${esc(pack.hashtags)}</p>
      <h3>Checklist qualité (${pack.checklist.score} %)</h3>
      ${pack.checklist.items.map(item => `<div class="check plan-check ${item.done ? "done" : ""}">
        <input type="checkbox" data-pack-check="${esc(item.key)}" data-track-id="${plan.focus.track.id}"
          ${item.done ? "checked" : ""} ${item.auto ? "disabled" : ""} aria-label="${esc(item.label)}">
        <div><div class="check-label"><strong>${esc(item.label)}</strong>${item.auto ? ' <span class="badge ok">auto ✓</span>' : ""}</div>
        <div class="muted small">${esc(item.detail)}</div></div></div>`).join("")}
      <div class="row">
        <button class="btn primary" data-action="autopilot-copy" data-platform="${esc(pack.platform)}">Copier</button>
        <button class="btn" data-action="autopilot-share" data-platform="${esc(pack.platform)}">Partager</button>
        <button class="btn" data-action="autopilot-regen-angle" data-platform="${esc(pack.platform)}">↻ Régénérer l'angle</button>
      </div>
      <div class="row">
        <button class="btn" data-action="autopilot-validate" data-platform="${esc(pack.platform)}">${validated ? "Validé ✓" : "Valider"}</button>
        <button class="btn primary" data-action="autopilot-done" data-platform="${esc(pack.platform)}">${done ? "Fait ✓" : "Fait / publié"}</button>
      </div>`
      : `<p><span class="badge bad">Bloqué</span> ${esc(pack.error)}</p>
        <button class="btn primary big-btn" data-action="goto" data-screen="connections">Compléter le lien dans Connexions →</button>`}
    </article>`; }).join("")}

    <h2>File de publication par canal</h2>
    <article class="card">
      ${plan.publicationQueue.map(q => `<div class="check">
        <div style="flex:1"><strong>${esc(q.label)}</strong>
        <div><span class="badge ${q.status === "ready_auto" ? "ok" : q.status === "paused" ? "warn" : "bad"}">${esc(q.statusLabel)}</span></div>
        <div class="muted small">${esc(q.note)}</div>
        ${q.packOk ? `<div class="muted small">« ${esc(q.title)} » · ${esc(q.angle)} · ${esc(q.time)}</div>`
          : `<div class="muted small">${esc(q.packError)}</div>`}</div>
        <div class="grid" style="flex:0 0 auto">
          ${q.status === "ready_auto" && q.packOk ? `<button class="btn primary" data-action="autopilot-copy-claude" data-channel="${esc(q.channel)}">Copier la demande pour Muse</button>` : ""}
          <a class="btn" href="${channelUrl[q.channel]}" target="_blank" rel="noopener">Ouvrir ${esc(q.label)}</a>
          <button class="btn" data-action="autopilot-done" data-platform="${esc(q.platform)}" data-channel="${esc(q.channel)}">Marquer publié</button>
        </div></div>`).join("")}
      <p class="muted small">Pour Instagram/Facebook/Threads : copie la demande, colle-la à Muse, il publie via les comptes connectés.
      Pour TikTok/YouTube : copie le pack ci-dessus et publie en 1 tap dans ton application.</p>
    </article>

    <h2>File des 7 prochains jours</h2>
    <article class="card">
      ${plan.queue7.map(q => `<div class="check"><div style="flex:1">
        <strong>${fmtDate(q.date)} · ${esc(q.platform)} · ${esc(q.time)}</strong>
        <div>« ${esc(q.title)} » — ${esc(q.artist)} · angle ${esc(q.angle)}</div>
        <div class="muted small">${esc(q.reason)}</div></div></div>`).join("")}
    </article>

    <h2>Journal des décisions de l'autopilote</h2>
    <article class="card"><ul class="reco-list">${plan.journal.map(j => `<li>${esc(j)}</li>`).join("")}</ul>
    ${(state.publicationLog || []).length ? `<h3>Journal des publications</h3>
      ${(state.publicationLog || []).slice().reverse().slice(0, 15).map(p => `<div class="check"><div style="flex:1">
        <strong>${esc(p.channel || p.platform || "")}</strong> · « ${esc(p.title || "")} »
        <div class="muted small">${fmtDate(p.date)} · angle ${esc(p.angle || "")} · statut ${esc(p.status || "")}</div></div></div>`).join("")}` : ""}
    </article>`
    : `<div class="empty">${esc(plan.error || "Aucun plan possible.")}</div>`}

    <h2>Apprentissage par les chiffres réels</h2>
    <article class="card">
      ${learning.hasData ? `<p><span class="badge ok">${learning.measured} publication(s) mesurée(s)</span></p>
        <ul class="reco-list">${learning.lessons.map(l => `<li>${esc(l)}</li>`).join("")}</ul>
        <p class="muted small">Preuve chiffrée ci-dessus, calculée uniquement depuis tes saisies (expériences, résultats autopilote, clips Contenu).
        Le prochain titre, l'angle et les plateformes en tiennent compte dès 2 mesures par angle.</p>`
      : `<p><span class="badge warn">Réglages de départ</span></p><p class="muted">${esc(learning.defaultsLabel)}</p>`}
      <form data-form="autopilot-result">
        <label>Titre<select name="trackId">${state.tracks.map(t =>
          `<option value="${t.id}" ${plan.focus && t.id === plan.focus.track.id ? "selected" : ""}>${esc(t.title || "Sans titre")} — ${esc(t.artist || "")}</option>`).join("")}</select></label>
        <div class="grid two">
          <div>${selectField("Plateforme", "platform", "TikTok", ["TikTok", "YouTube Shorts", "Instagram Reels", "Facebook", "Threads"])}</div>
          <div>${selectField("Angle", "angle", plan.angle ? plan.angle.angle : C.PRO_ANGLES[0], C.PRO_ANGLES)}</div>
          <div>${field("Date", "date", today, 'type="date"')}</div>
          <div>${field("Heure de publication (ex. 19h)", "time", "", 'placeholder="19h"')}</div>
          <div>${field("Vues", "views", "", 'type="number" min="0" inputmode="numeric"')}</div>
          <div>${field("Écoutes / clics lien", "streams", "", 'type="number" min="0" inputmode="numeric"')}</div>
          <div>${field("Saves / sauvegardes", "saves", "", 'type="number" min="0" inputmode="numeric"')}</div>
        </div>
        <button class="btn primary big-btn" type="submit">Enregistrer les chiffres réels</button>
      </form>
    </article>

    <h2>Veille opportunités (0 €, sources officielles)</h2>
    <p class="muted small">Sources vérifiées le 29 décembre 2026. Aucune deadline inventée : quand elle dépend
    de ta sortie ou de la source, c'est écrit. Les appels sync sans source officielle vérifiable sont écartés pour l'instant.</p>
    ${opps.map(o => `<article class="card">
      <div class="row between"><strong>${esc(o.title)}</strong>
      <span class="badge ${o.score >= 80 ? "ok" : o.score >= 60 ? "warn" : ""}">score ${o.score}/100</span></div>
      <p class="muted small">${esc(o.scoreReason)}<br>Source : ${esc(o.source)} · Délai : ${esc(o.deadline)}</p>
      <p>${esc(o.action)}</p>
      <p class="muted small">Titre à proposer : <strong>${esc(o.suggestedTrack)}</strong><br>${esc(o.suggestedNote)}</p>
      <div class="row">
        <a class="btn primary" href="${esc(o.openUrl || o.url)}" target="_blank" rel="noopener">${esc(o.openLabel || "Ouvrir la source")}</a>
        <a class="btn" href="${esc(o.sourceUrl)}" target="_blank" rel="noopener">Lire la règle officielle</a>
      </div>
      <div class="row" role="group" aria-label="Statut opportunité">
        ${["à faire", "fait", "écarté"].map(st => `<button class="btn ${o.status === st ? "primary" : ""}"
          data-action="opp-status" data-id="${esc(o.id)}" data-status="${st}">${st === "à faire" ? "À faire" : st === "fait" ? "Fait ✓" : "Écarté"}${o.status === st ? " ●" : ""}</button>`).join("")}
      </div>
    </article>`).join("")}

    <h2>Pipeline Suno — création</h2>
    <article class="card hero">
      <p class="muted small">Idées → prompt Suno prêt à copier → statut → checklist avant DistroKid.
      Les droits selon ton offre Suno sont un point de contrôle à vérifier par toi sur ton compte :
      l'app n'affirme aucune condition commerciale à ta place.</p>
      <form data-form="suno-idea">
        ${field("Titre de travail", "title", "", 'placeholder="Ex. Danse dans la cuisine" required')}
        ${field("Thème / idée", "theme", "", 'placeholder="De quoi parle la chanson ?"')}
        <div class="grid two">
          <div>${selectField("Alias artiste", "alias", "KarManoX", C.SUNO_ALIASES)}</div>
          <div>${selectField("Angle de promotion", "angle", "Moment fort", C.PRO_ANGLES)}</div>
          <div>${field("Genre", "genre", "", 'placeholder="pop française entraînante"')}</div>
          <div>${field("Ambiance", "mood", "", 'placeholder="joyeuse, lumineuse"')}</div>
          <div>${selectField("Langue", "language", "français", ["français", "anglais", "français et anglais"])}</div>
        </div>
        <button class="btn primary big-btn" type="submit">Ajouter l'idée et générer le prompt Suno</button>
      </form>
      <a class="btn" href="https://suno.com/" target="_blank" rel="noopener" style="margin-top:10px">Ouvrir Suno</a>
    </article>
    ${(state.sunoIdeas || []).length ? (state.sunoIdeas || []).slice().reverse().map(idea => {
      const prompt = C.sunoPrompt(idea, idea.seed || 0);
      const cl = C.sunoChecklist(idea, idea.checks || {});
      return `<article class="card">
      <div class="row between"><strong>« ${esc(idea.title || "Sans titre")} » — ${esc(idea.alias || "")}</strong>
      <span class="badge ${cl.ready ? "ok" : "warn"}">checklist ${cl.score} %</span></div>
      <label>Statut<select data-suno-status="${idea.id}">${C.SUNO_STATUSES.map(st =>
        `<option ${st === idea.status ? "selected" : ""}>${esc(st)}</option>`).join("")}</select></label>
      <h3>Prompt Suno prêt à copier</h3><pre class="copy">${esc(prompt.full)}</pre>
      <div class="row">
        <button class="btn primary" data-action="suno-copy" data-id="${idea.id}">Copier le prompt</button>
        <button class="btn" data-action="suno-regen" data-id="${idea.id}">↻ Régénérer</button>
        <a class="btn" href="https://suno.com/" target="_blank" rel="noopener">Ouvrir Suno</a>
        <button class="btn ghost" data-action="suno-delete" data-id="${idea.id}" aria-label="Supprimer l'idée">✕</button>
      </div>
      <h3>Checklist avant distribution</h3><p class="muted small">${esc(cl.verdict)}</p>
      ${cl.items.map(item => `<div class="check plan-check ${item.done ? "done" : ""}">
        <input type="checkbox" data-suno-check="${esc(item.key)}" data-idea-id="${idea.id}"
          ${item.done ? "checked" : ""} aria-label="${esc(item.label)}">
        <div><div class="check-label"><strong>${esc(item.label)}</strong></div>
        <div class="muted small">${esc(item.detail)}</div></div></div>`).join("")}
    </article>`; }).join("") : `<div class="empty">Aucune idée Suno pour l'instant : ajoute la première ci-dessus, le prompt se génère tout seul.</div>`}

    <h2>Économie musique</h2>
    <article class="card">
      ${eco.empty ? `<p class="muted">Aucun revenu ni coût saisi : rien n'est pré-rempli ni inventé.
        Saisis tes relevés DistroKid/plateformes ci-dessous ou importe un CSV
        (<code>date,titre,plateforme,type,montant,label</code>). Aucune connexion bancaire.</p>`
      : `<div class="grid two">
        <div><span class="badge ok">Revenus</span><div class="score" style="font-size:30px">${eco.revenue.toLocaleString("fr-FR")} €</div></div>
        <div><span class="badge warn">Coûts</span><div class="score" style="font-size:30px">${eco.cost.toLocaleString("fr-FR")} €</div></div>
        <div><span class="badge">Solde</span><div class="score" style="font-size:30px">${eco.balance.toLocaleString("fr-FR")} €</div></div>
        <div><span class="badge">Lignes</span><div class="score" style="font-size:30px">${eco.count}</div></div></div>
        <h3>Revenu par titre</h3>
        ${eco.byTrack.slice(0, 10).map(r => `<div class="check"><div style="flex:1"><strong>${esc(r.key)}</strong>
          <div class="muted small">revenus ${r.revenue.toLocaleString("fr-FR")} € · coûts ${r.cost.toLocaleString("fr-FR")} € · ${r.count} ligne(s)</div></div>
          <strong>${r.balance.toLocaleString("fr-FR")} €</strong></div>`).join("")}
        <h3>Par plateforme / par mois</h3>
        <p class="muted small">${eco.byPlatform.map(r => esc(r.key) + " : " + r.balance.toLocaleString("fr-FR") + " €").join(" · ")}</p>
        <p class="muted small">${eco.byMonth.map(r => esc(r.key) + " : " + r.balance.toLocaleString("fr-FR") + " €").join(" · ")}</p>`}
      ${goals.length ? `<h3>Objectifs par palier (existants)</h3>
        ${goals.map(g => `<div class="health-part"><div class="row between"><strong>${esc(g.label)}</strong>
          <span class="badge ${g.reached ? "ok" : "warn"}">${g.current.toLocaleString("fr-FR")} / ${g.target.toLocaleString("fr-FR")} · ${g.percent} %</span></div>
          <div class="meter small-meter"><i style="width:${g.percent}%"></i></div></div>`).join("")}` : ""}
      <form data-form="economy-entry">
        <label>Titre<select name="trackId"><option value="">Sans titre / général</option>${state.tracks.map(t =>
          `<option value="${t.id}">${esc(t.title || "Sans titre")} — ${esc(t.artist || "")}</option>`).join("")}</select></label>
        <div class="grid two">
          <div>${field("Date", "date", today, 'type="date"')}</div>
          <div>${selectField("Type", "type", "revenu", ["revenu", "coût"])}</div>
          <div>${field("Montant (€)", "amount", "", 'type="number" step="0.01" min="0" inputmode="decimal" required')}</div>
          <div>${selectField("Plateforme / source", "platform", "DistroKid", ["DistroKid", "Spotify", "TikTok", "YouTube", "Instagram", "Deezer", "Apple Music", "Autre"])}</div>
        </div>
        ${field("Libellé", "label", "", 'placeholder="Ex. relevé DistroKid du mois"')}
        <button class="btn primary big-btn" type="submit">Ajouter au registre</button>
      </form>
      <label>Importer un CSV économie<input id="economy-file" type="file" accept=".csv,text/csv"></label>
      <div class="row">
        <button class="btn" data-action="economy-export-csv">Exporter CSV</button>
        <button class="btn" data-action="economy-export-json">Exporter JSON</button>
      </div>
      ${(state.economy || []).length ? `<h3>Dernières lignes</h3>
        ${(state.economy || []).slice().reverse().slice(0, 15).map(e => `<div class="check">
          <div style="flex:1"><strong>${esc(e.trackTitle || "Général")}</strong> · ${esc(e.platform || "")}
          <div class="muted small">${fmtDate(e.date)} · ${esc(e.type)} · ${esc(e.label || "")}</div></div>
          <strong>${e.type === "coût" ? "−" : "+"}${C.num(e.amount).toLocaleString("fr-FR")} €</strong>
          <button class="btn ghost" data-action="economy-delete" data-id="${e.id}" aria-label="Supprimer la ligne">✕</button></div>`).join("")}` : ""}
    </article>

    <h2>Autonomie sans tokens — qui fait quoi</h2>
    <article class="card">
      <h3>L'app fait seule (0 token, 0 €)</h3>
      <ul class="reco-list">
        <li>Choisit le titre focus du jour et explique pourquoi (liens, complétude, récence, chiffres saisis, rotation).</li>
        <li>Génère les 3 packs (accroche 3 s, texte à l'écran, légende, hashtags, mots-clés, lien réel, horaire, checklist) et la file des 7 jours.</li>
        <li>Apprend de tes chiffres saisis : plateforme, angle et créneau gagnants avec la preuve.</li>
        <li>Score les opportunités gratuites officielles et propose le titre à pousser.</li>
        <li>Prépare les prompts Suno et tient le registre économie revenus/coûts.</li>
        <li>Met en file la publication par canal et journalise chaque publication.</li>
      </ul>
      <h3>Il te reste</h3>
      <ul class="reco-list">
        <li>Valider ou régénérer l'angle si un pack ne te plaît pas (pause du mode auto possible à tout moment).</li>
        <li>Publier en 1 tap sur TikTok/YouTube ; demander à Muse de publier sur Instagram/Facebook/Threads (minimum de tokens).</li>
        <li>Saisir les vues/écoutes/saves après publication pour que l'app apprenne.</li>
        <li>Les gestes DistroKid et Suno dans tes applications (upload, pitch, droits selon ton offre).</li>
      </ul>
      <p class="muted small">Limite honnête : sans serveur ni clés (et aucune clé stockée ici), la PWA ne publie pas
      littéralement toute seule et ne récupère pas les chiffres des plateformes automatiquement.
      Tout le reste — décider, préparer, classer, apprendre — est autonome et gratuit.</p>
      <div class="row">
        <button class="btn primary" data-action="export-json">Exporter tout l'état (JSON)</button>
        <button class="btn" data-action="goto-backup">Importer / restaurer</button>
      </div>
    </article>`;
  const ecoFile = $("#economy-file");
  if (ecoFile) ecoFile.addEventListener("change", async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const parsed = C.parseEconomyCSV(await file.text(), state.tracks);
      if (!parsed.entries.length) return toast("CSV économie : aucune ligne lisible (colonnes date,titre,plateforme,type,montant).");
      state.economy = (state.economy || []).concat(parsed.entries.map(x => Object.assign({ id: uid() }, x)));
      save(); renderAutopilot();
      toast(parsed.entries.length + " ligne(s) économie importée(s)" +
        (parsed.skipped ? ", " + parsed.skipped + " ignorée(s)" : "") + " ✓");
    } catch (err) { toast("Import économie impossible : " + err.message); }
  });
  /* Les cases checklist des packs renvoient vers l'écran courant. */
  document.querySelectorAll("#screen-autopilot [data-pack-check]").forEach(box =>
    box.addEventListener("change", () => setTimeout(renderAutopilot, 0)));
}

/* ---------- Import / Sauvegarde / Supabase ---------- */
const supabaseConfigured = () => !!(CFG.supabaseUrl && CFG.supabasePublishableKey);
function session() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; } }
function renderBackup() {
  const ses = session();
  $("#screen-backup").innerHTML = `
    <h1>Import / Sauvegarde</h1>
    <p class="muted">Dernière sauvegarde : ${state.lastBackup ? new Date(state.lastBackup).toLocaleString("fr-FR") : "jamais"}. Exporte une fois par semaine.</p>
    <article class="card"><h3 style="margin-top:0">Exporter</h3><div class="grid two">
      <button class="btn primary" data-action="export-json">Sauvegarde complète JSON</button>
      <button class="btn" data-action="export-tracks-csv">Titres en CSV</button>
      <button class="btn" data-action="export-stats-csv">Stats en CSV</button>
      <button class="btn" data-action="export-ics">Calendrier .ics</button>
    </div></article>
    <article class="card"><h3 style="margin-top:0">Importer</h3>
      <p class="muted small"><strong>Catalogue DistroKid massif (JSON ou CSV, centaines de titres) :</strong>
      champs <code>title, artist, date, hyperfollow, spotify, apple, deezer, isrc, upc</code>
      (acceptés aussi : titre, artiste, releaseDate, genre, mood, story, youtube, tiktok, instagram).
      Déduplication automatique par ISRC, sinon titre + artiste ; les fiches existantes sont complétées, jamais dupliquées.<br>
      Exemple JSON : <code>[{"title":"La zizanie","artist":"KaorMoniX","date":"2026-12-28","hyperfollow":"https://distrokid.com/hyperfollow/…","isrc":"…","upc":"…"}]</code><br>
      CSV stats : trackTitle,platform,date,streams,listeners,saves,playlistAdds,followers,shares,completion.</p>
      <label>Type d'import<select id="import-kind">
        <option value="catalog">Catalogue DistroKid JSON/CSV (massif)</option><option value="tracks">Titres CSV</option><option value="stats">Stats CSV</option><option value="json">Restaurer un JSON</option>
      </select></label>
      <label>Fichier<input id="import-file" type="file" accept=".csv,.json,text/csv,application/json"></label>
      <div id="import-preview">${pendingImport ? pendingImport.html : ""}</div>
    </article>
    <article class="card"><h3 style="margin-top:0">Synchronisation Supabase (optionnelle)</h3>
    ${supabaseConfigured() ? `
      <p class="muted small">État : ${ses ? "connecté (" + esc(ses.email || "") + ")" : "non connecté"}. Tes données restent aussi en local.</p>
      ${ses ? `<div class="row"><button class="btn primary" data-action="sync-push">Envoyer vers Supabase</button>
        <button class="btn" data-action="sync-pull">Récupérer depuis Supabase</button>
        <button class="btn ghost" data-action="sync-logout">Se déconnecter</button></div>`
      : `<form data-form="login">
          ${field("E-mail", "email", "", 'type="email" autocomplete="email" required')}
          ${field("Mot de passe Supabase", "password", "", 'type="password" autocomplete="current-password"')}
          <div class="row"><button class="btn primary" type="submit">Se connecter</button>
          <button class="btn" type="button" data-action="magic-link">Recevoir un lien magique</button></div>
          <p class="muted small">Uniquement le mot de passe de ton compte Supabase de cette application — jamais ceux de DistroKid ou Spotify.</p>
        </form>`}
    ` : `<p class="muted">Non configurée : l'application fonctionne entièrement en local sur ton téléphone.
      Pour activer la synchronisation, crée un projet Supabase gratuit séparé, exécute <code>supabase/schema.sql</code>,
      puis renseigne <code>config.js</code> (voir DEPLOIEMENT.md).</p>`}
    </article>
    <article class="card"><h3 style="margin-top:0">Zone sensible</h3>
      <button class="btn danger" data-action="reset-all">Réinitialiser toutes les données locales</button></article>`;
  $("#import-file").addEventListener("change", onImportFile);
}
async function onImportFile(e) {
  const file = e.target.files[0]; if (!file) return;
  const kind = $("#import-kind").value; const text = await file.text();
  try {
    if (kind === "catalog") {
      let records;
      if (/^\s*[\[{]/.test(text)) {
        const data = JSON.parse(text);
        records = Array.isArray(data) ? data : (data.tracks || data.catalog || data.releases);
        if (!Array.isArray(records)) throw new Error("JSON catalogue invalide : tableau de titres attendu.");
      } else {
        const parsed = C.parseCSV(text);
        records = parsed.records;
        if (!records.length) throw new Error("CSV catalogue vide ou sans lignes de données.");
      }
      const preview = C.mergeCatalog(state.tracks, records, () => uid());
      pendingImport = { kind, records, html: `<p><span class="badge warn">Prévisualisation catalogue</span>
        ${records.length} ligne(s) lue(s) : ${preview.added} nouveau(x) titre(s), ${preview.updated} fiche(s) complétée(s),
        ${preview.skipped} doublon(s)/ligne(s) ignoré(s). Catalogue après import : ${preview.total} titre(s).</p>
        <pre class="copy">${esc(JSON.stringify(records.slice(0, 3), null, 1))}</pre>
        <button class="btn primary big-btn" data-action="confirm-import">Importer le catalogue ✓</button>` };
    } else if (kind === "json") {
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.tracks)) throw new Error("JSON invalide : aucun tableau tracks.");
      pendingImport = { kind, data, html: `<p><span class="badge warn">Prévisualisation</span>
        ${data.tracks.length} titre(s), ${(data.contents || []).length} clip(s), ${(data.stats || []).length} relevé(s).
        La restauration remplacera les données locales actuelles.</p>
        <button class="btn primary" data-action="confirm-import">Confirmer la restauration</button>` };
    } else {
      const { headers, records } = C.parseCSV(text);
      if (!records.length) throw new Error("CSV vide ou sans lignes de données.");
      const required = kind === "tracks" ? "title" : "trackTitle";
      if (!headers.includes(required)) throw new Error("Colonne obligatoire manquante : " + required);
      pendingImport = { kind, records, html: `<p><span class="badge warn">Prévisualisation</span>
        ${records.length} ligne(s), colonnes : ${esc(headers.join(", "))}. Les doublons seront ignorés.</p>
        <pre class="copy">${esc(JSON.stringify(records.slice(0, 3), null, 1))}</pre>
        <button class="btn primary" data-action="confirm-import">Confirmer l'import</button>` };
    }
  } catch (err) { pendingImport = null; toast("Import impossible : " + err.message); }
  renderBackup();
}
function confirmImport() {
  if (!pendingImport) return;
  let added = 0, skipped = 0;
  if (pendingImport.kind === "json") {
    const hadFlag = pendingImport.data && pendingImport.data.catalogMigration === CATALOG_MIGRATION;
    state = ensureV6(Object.assign(seedState(), pendingImport.data));
    if (!hadFlag) { state.catalogMigration = ""; if (migrateStateCatalog(state)) catalogToastPending = true; }
    state.tasksDone = state.tasksDone || {}; added = state.tracks.length;
  } else if (pendingImport.kind === "catalog") {
    const merged = C.mergeCatalog(state.tracks, pendingImport.records, () => uid());
    state.tracks = merged.tracks.map(t => blankTrack(Object.assign({}, t, { id: t.id })));
    added = merged.added; skipped = merged.skipped;
    pendingImport = null; save(); renderBackup();
    toast(`Catalogue importé : ${merged.added} ajouté(s), ${merged.updated} complété(s), ${merged.skipped} doublon(s) ignoré(s). Total ${merged.total} titres ✓`);
    return;
  } else if (pendingImport.kind === "tracks") {
    for (const r of pendingImport.records) {
      if (!r.title) { skipped++; continue; }
      const dup = state.tracks.some(t => t.title.toLowerCase() === r.title.toLowerCase() &&
        (t.artist || "").toLowerCase() === (r.artist || "").toLowerCase());
      if (dup) { skipped++; continue; }
      state.tracks.push(blankTrack(Object.assign({}, r, { id: uid() }))); added++;
    }
  } else {
    for (const r of pendingImport.records) {
      let t = state.tracks.find(x => x.title.toLowerCase() === String(r.trackTitle || "").toLowerCase());
      if (!t) { t = blankTrack({ title: r.trackTitle || "Sans titre" }); state.tracks.push(t); }
      const dup = state.stats.some(s => s.trackId === t.id && s.platform === (r.platform || "Spotify") && s.date === r.date);
      if (dup) { skipped++; continue; }
      state.stats.push(blankStat(Object.assign({}, r, { id: uid(), trackId: t.id }))); added++;
    }
  }
  pendingImport = null; save(); renderBackup();
  if (catalogToastPending) { catalogToastPending = false; toast("Catalogue DistroKid chargé : 239 titres, liens des 50 récentes complétés ✓"); }
  else toast(`Import terminé : ${added} ajouté(s), ${skipped} doublon(s) ignoré(s).`);
}
async function supabaseFetch(path, options) {
  const ses = session();
  const res = await fetch(CFG.supabaseUrl.replace(/\/$/, "") + path, Object.assign({}, options, {
    headers: Object.assign({ "apikey": CFG.supabasePublishableKey, "Content-Type": "application/json" },
      ses ? { "Authorization": "Bearer " + ses.access_token } : {}, (options && options.headers) || {})
  }));
  if (!res.ok) throw new Error("Supabase " + res.status + " : " + (await res.text()).slice(0, 180));
  return res.status === 204 ? null : res.json();
}
async function syncPush() {
  const ses = session(); if (!ses) return toast("Connecte-toi d'abord.");
  await supabaseFetch("/rest/v1/app_state", { method: "POST",
    headers: { "Prefer": "resolution=merge-duplicates" },
    body: JSON.stringify({ owner_id: ses.user.id, data: state, updated_at: new Date().toISOString() }) });
  toast("Données envoyées vers Supabase ✓");
}
async function syncPull() {
  const ses = session(); if (!ses) return toast("Connecte-toi d'abord.");
  const rows = await supabaseFetch("/rest/v1/app_state?select=data,updated_at&owner_id=eq." + ses.user.id);
  if (!rows.length) return toast("Aucune donnée Supabase pour ce compte.");
  if (!confirm("Remplacer les données locales par celles de Supabase (" + rows[0].updated_at + ") ?")) return;
  const hadFlag = rows[0].data && rows[0].data.catalogMigration === CATALOG_MIGRATION;
  state = ensureV6(Object.assign(seedState(), rows[0].data));
  if (!hadFlag) { state.catalogMigration = ""; migrateStateCatalog(state); }
  save(); renderBackup(); toast(hadFlag ? "Données récupérées ✓" : "Catalogue DistroKid chargé : 239 titres, liens des 50 récentes complétés ✓");
}

/* ---------- Actions globales ---------- */
document.addEventListener("click", async e => {
  const btn = e.target.closest("[data-action]"); if (!btn) return;
  const a = btn.dataset.action, id = btn.dataset.id;
  try {
    if (a === "goto") showScreen(btn.dataset.screen);
    else if (a === "goto-backup") showScreen("backup");
    else if (a === "done-task") { state.tasksDone[btn.dataset.key] = true; save(); renderToday(); toast("Action terminée ✓"); }
    else if (a === "new-track") { const t = blankTrack(); state.tracks.unshift(t); editingTrack = t.id; save(); renderTracks(); }
    else if (a === "edit-track") { editingTrack = id; showScreen("tracks"); }
    else if (a === "delete-track") { if (confirm("Supprimer ce titre et ses clips/stats ?")) {
      state.tracks = state.tracks.filter(t => t.id !== id);
      state.contents = state.contents.filter(c => c.trackId !== id);
      state.stats = state.stats.filter(s => s.trackId !== id); save(); renderTracks(); } }
    else if (a === "new-content") { const c = blankContent(); state.contents.unshift(c); editingContent = c.id; save(); renderContent(); }
    else if (a === "edit-content") { editingContent = id; renderContent(); }
    else if (a === "delete-content") { if (confirm("Supprimer ce clip ?")) { state.contents = state.contents.filter(c => c.id !== id); save(); renderContent(); } }
    else if (a === "new-curator") { const c = blankCurator(); state.curators.unshift(c); editingCurator = c.id; save(); renderPlaylists(); }
    else if (a === "edit-curator") { editingCurator = id; renderPlaylists(); }
    else if (a === "delete-curator") { if (confirm("Supprimer cette entrée ?")) { state.curators = state.curators.filter(c => c.id !== id); save(); renderPlaylists(); } }
    else if (a === "new-stat") { const s = blankStat(); state.stats.unshift(s); editingStat = s.id; save(); renderStats(); }
    else if (a === "edit-stat") { editingStat = id; renderStats(); }
    else if (a === "delete-stat") { if (confirm("Supprimer ce relevé ?")) { state.stats = state.stats.filter(s => s.id !== id); save(); renderStats(); } }
    else if (a === "cancel-edit") { editingTrack = editingContent = editingCurator = editingStat = null;
      showScreen(document.querySelector(".bottom-nav button.active").dataset.screen); }
    else if (a === "copy") {
      const t = trackById(id); const kind = btn.dataset.copyKind;
      const caps = C.socialCaptions(t), prompts = C.creativePrompts(t);
      const text = kind === "pitch" ? C.spotifyPitch(t) : kind === "brief" ? C.distributorBrief(t)
        : kind === "curator" ? C.curatorMessage(t, null)
        : kind.startsWith("cap-") ? caps[kind.slice(4)]
        : kind === "prompt-chatgpt" ? prompts.chatgpt : prompts.loremotion;
      copyText(text, "Texte");
    }
    else if (a === "copy-curator") {
      const top = state.tracks.slice().sort((x, y) => scoreOf(y).total - scoreOf(x).total)[0];
      copyText(C.curatorMessage(top, state.curators.find(c => c.id === id)), "Message");
    }
    else if (a === "export-json") { state.lastBackup = new Date().toISOString(); save();
      download("karma-music-boost-sauvegarde.json", JSON.stringify(state, null, 2), "application/json"); renderBackup(); toast("Sauvegarde exportée ✓"); }
    else if (a === "export-tracks-csv") {
      const headers = ["title", "artist", "status", "releaseDate", "genre", "mood", "story", "comparables", "isrc", "upc", "chorusStart", "hyperfollow", "spotify", "deezer", "apple", "youtube", "tiktok", "instagram"];
      download("titres.csv", C.toCSV(headers, state.tracks), "text/csv;charset=utf-8"); }
    else if (a === "export-stats-csv") {
      const headers = ["trackTitle", "platform", "date", "streams", "listeners", "saves", "playlistAdds", "followers", "shares", "completion"];
      download("stats.csv", C.toCSV(headers, state.stats.map(s => Object.assign({ trackTitle: trackById(s.trackId)?.title || "" }, s))), "text/csv;charset=utf-8"); }
    else if (a === "export-ics") download("karma-music-boost-calendrier.ics", C.buildICS(allTasks()), "text/calendar;charset=utf-8");
    else if (a === "regen-hooks") {
      state.hookSeed = (state.hookSeed || 0) + 1; save(); renderPilotage();
      toast("Nouvelles accroches générées ↻");
    }
    else if (a === "copy-hook") {
      const t = trackById(state.hookTrackId) || state.tracks[0];
      const hook = C.hookLab(t, state.hookSeed || 0)[Number(btn.dataset.index)];
      if (hook) { copyText(hook.text, "Accroche"); btn.textContent = "Copié ✓"; }
    }
    else if (a === "start-plan" || a === "restart-plan") {
      const top = C.priorityTrack(state);
      if (!top) return toast("Ajoute d'abord un titre actif.");
      state.plan28 = { trackId: top.track.id, startDate: todayISO() }; save(); renderPilotage();
      toast("Plan 28 jours démarré pour « " + (top.track.title || "") + " » ✓");
    }
    else if (a === "paste-links") {
      const t = trackById(connectionsTrackId);
      if (!t) return toast("Choisis d'abord un titre.");
      const text = ($("#paste-links") || {}).value || "";
      if (!text.trim()) return toast("Colle d'abord un lien dans le champ.");
      const { track: next, results, unknown } = C.applyLinks(t, text);
      if (!results.length && !unknown.length)
        return toast("Aucun lien reconnu : colle une adresse complète en https://…");
      Object.assign(t, next); save();
      const lines = results.map(r => `<p>✓ Lien ${esc(r.label)} enregistré pour « ${esc(t.title || "")} »${r.replaced ? " (remplace l'ancien)" : ""}</p>`);
      for (const u of unknown) lines.push(u.known
        ? `<p>○ Lien ${esc(u.label)} reconnu, mais ce n'est pas un lien de titre à ranger : ouvre-le depuis les boutons DistroKid ci-dessus.</p>`
        : `<p>✕ Lien non reconnu (${esc(u.label)}) : plateformes acceptées HyperFollow, Spotify, Deezer, Apple, YouTube, TikTok, Instagram.</p>`);
      lastPasteHtml = `<div class="paste-result">${lines.join("")}</div>`;
      renderConnections();
      toast(results.length ? results.length + " lien(s) rangé(s) pour « " + (t.title || "") + " » ✓" : "Aucun lien rangé, voir le détail.");
    }
    else if (a === "copy-pack") {
      const t = trackById(id); const pack = t && C.linkPack(t);
      if (!pack) toast("Aucun lien connu pour ce titre : colle d'abord un lien dans Connexions.");
      else { copyText(pack, "Pack de liens"); btn.textContent = "Copié ✓"; }
    }
    else if (a === "share-pack") { const t = trackById(id); if (t) await sharePack(t); }
    else if (a === "more-tracks") { trackLimit += 30; renderTracks(); toast(trackLimit + " titres affichés maximum"); }
    else if (a === "visibility-track") { state.visibilityTrackId = id; save(); showScreen("visibility");
      toast("Pack préparé pour « " + (trackById(id)?.title || "") + " » ✓"); }
    else if (a === "regen-pack") { state.contentSeed = (state.contentSeed || 0) + 1; save(); renderVisibility();
      toast("Nouveau pack de contenu généré ↻"); }
    else if (a === "copy-pack-part") {
      const t = trackById(state.visibilityTrackId) || state.tracks[0];
      const pack = C.contentPack(t, state.contentSeed || 0); const part = btn.dataset.part;
      const text = part.startsWith("hook-") ? pack.hooks[Number(part.slice(5))].text
        : part.startsWith("caption-") ? pack.captions[part.slice(8)]
        : part === "prompt-chatgpt" ? pack.prompts.chatgpt : pack.prompts.loremotion;
      copyText(text, "Élément du pack"); btn.textContent = "Copié ✓";
    }
    else if (a === "delete-experiment") { if (confirm("Supprimer cette expérience ?")) {
      state.experiments = (state.experiments || []).filter(x => x.id !== id); save(); renderVisibility();
      toast("Expérience supprimée, leçons recalculées."); } }
    else if (a === "export-experiments") {
      const learning = C.learningInsights(state);
      download("karma-music-boost-experiences.json", JSON.stringify({
        exportedAt: new Date().toISOString(), experiments: state.experiments || [],
        lessons: learning.lessons, protocol: learning.protocol,
        bestPlatform: learning.bestPlatform, bestHook: learning.bestHook,
        bestArtist: learning.bestArtist, bestDay: learning.bestDay
      }, null, 2), "application/json");
      toast("Expériences et leçons exportées ✓");
    }
    else if (a === "toggle-auto") {
      ensureV6(state); state.autopilot.autoPublish = !state.autopilot.autoPublish; save(); renderAutopilot();
      toast(state.autopilot.autoPublish ? "Publication automatique réactivée ▶" : "Mode auto en pause ⏸ rien ne partira sans toi");
    }
    else if (a.startsWith("autopilot-")) {
      ensureV6(state);
      const plan = C.autopilotPlan(state, todayISO());
      const platform = btn.dataset.platform || "";
      const pack = (plan.packs || []).find(p => p.platform === platform) ||
        (plan.publicationQueue || []).find(q => q.platform === platform);
      const caption = pack && (pack.caption || "");
      if (a === "autopilot-copy") {
        if (!caption) return toast("Pack bloqué : " + ((pack && pack.error) || "lien manquant, voir Connexions."));
        copyText(caption, "Pack " + platform); btn.textContent = "Copié ✓";
      } else if (a === "autopilot-share") {
        if (!caption) return toast("Pack bloqué : lien manquant, voir Connexions.");
        await shareText("« " + (plan.focus.track.title || "") + " » — " + (plan.focus.track.artist || ""), caption);
      } else if (a === "autopilot-regen-angle") {
        const k = todayISO() + "|" + platform + "|" + plan.focus.track.id;
        state.autopilot.angleSeeds[k] = (state.autopilot.angleSeeds[k] || 0) + 1;
        save();
        const newPlan = C.autopilotPlan(state, todayISO());
        const newAngle = (newPlan.angles || {})[platform] || "";
        renderAutopilot();
        toast("Nouvel angle " + platform + " : « " + newAngle + " » ↻ packs, files et journal synchronisés");
      } else if (a === "autopilot-validate") {
        state.autopilot.validated[autopilotKey(plan, platform)] = true; save(); renderAutopilot();
        toast("Pack " + platform + " validé ✓ angle « " + ((pack && pack.angle) || plan.angle.angle) + " »");
      } else if (a === "autopilot-done") {
        const channel = btn.dataset.channel || platform;
        /* Angle journalisé = angle du pack/de la file de CE canal, jamais
           l'angle de base : c'est celui qui a été régénéré et validé. */
        const doneAngle = (pack && pack.angle) || (plan.angles || {})[platform] || plan.angle.angle;
        state.autopilot.done[autopilotKey(plan, platform)] = true;
        state.autopilot.history.push({ date: todayISO(), trackId: plan.focus.track.id, angle: doneAngle });
        state.publicationLog.push({ id: uid(), date: todayISO(), channel, platform,
          trackId: plan.focus.track.id, title: plan.focus.track.title || "",
          angle: doneAngle, status: "publié" });
        save(); renderAutopilot();
        toast("Publication journalisée ✓ saisis ses chiffres dans Apprentissage quand ils arrivent");
      } else if (a === "autopilot-copy-claude") {
        const q = (plan.publicationQueue || []).find(x => x.channel === btn.dataset.channel);
        if (!q || !q.packOk) return toast("Pack bloqué : lien manquant, voir Connexions.");
        copyText("Publie ce pack musique sur " + q.label + " (publication automatique activée par moi) :\n\n" +
          q.caption + "\n\nTitre : « " + q.title + " » — " + q.artist + " · angle " + q.angle +
          " · horaire conseillé " + q.time, "Demande pour Muse");
        btn.textContent = "Demande copiée ✓ colle-la à Muse";
      }
    }
    else if (a === "opp-status") {
      ensureV6(state); state.opportunityStatus[id] = btn.dataset.status; save(); renderAutopilot();
      toast("Opportunité marquée « " + btn.dataset.status + " » ✓");
    }
    else if (a === "suno-copy" || a === "suno-regen" || a === "suno-delete") {
      ensureV6(state);
      const idea = (state.sunoIdeas || []).find(x => x.id === id);
      if (!idea) return toast("Idée introuvable.");
      if (a === "suno-copy") { copyText(C.sunoPrompt(idea, idea.seed || 0).full, "Prompt Suno"); btn.textContent = "Copié ✓"; }
      else if (a === "suno-regen") { idea.seed = (idea.seed || 0) + 1; save(); renderAutopilot(); toast("Prompt Suno régénéré ↻"); }
      else if (confirm("Supprimer cette idée Suno ?")) {
        state.sunoIdeas = state.sunoIdeas.filter(x => x.id !== id); save(); renderAutopilot(); toast("Idée supprimée.");
      }
    }
    else if (a === "economy-delete") {
      ensureV6(state); state.economy = (state.economy || []).filter(x => x.id !== id);
      save(); renderAutopilot(); toast("Ligne économie supprimée.");
    }
    else if (a === "economy-export-csv") {
      const headers = ["date", "titre", "plateforme", "type", "montant", "label"];
      download("karma-music-boost-economie.csv", C.toCSV(headers, (state.economy || []).map(e => ({
        date: e.date, titre: e.trackTitle || "", plateforme: e.platform || "",
        type: e.type, montant: e.amount, label: e.label || "" }))), "text/csv;charset=utf-8");
      toast("Économie exportée en CSV ✓");
    }
    else if (a === "economy-export-json") {
      download("karma-music-boost-economie.json", JSON.stringify({
        exportedAt: new Date().toISOString(), entries: state.economy || [],
        summary: C.economySummary(state.economy || []) }, null, 2), "application/json");
      toast("Économie exportée en JSON ✓");
    }
    else if (a === "confirm-import") confirmImport();
    else if (a === "reset-all") { if (confirm("Tout effacer et repartir du catalogue DistroKid de 239 titres ?")) {
      state = seedState(); save(); showScreen("today"); toast("Données réinitialisées."); } }
    else if (a === "magic-link") {
      const email = document.querySelector('[data-form="login"] [name="email"]').value.trim();
      if (!email) return toast("Saisis ton e-mail d'abord.");
      await supabaseFetch("/auth/v1/otp", { method: "POST", body: JSON.stringify({ email, create_user: true }) });
      toast("Lien magique envoyé à " + email);
    }
    else if (a === "sync-push") await syncPush();
    else if (a === "sync-pull") await syncPull();
    else if (a === "sync-logout") { localStorage.removeItem(SESSION_KEY); updateSyncState(); renderBackup(); }
  } catch (err) { toast("Erreur : " + err.message); }
});
document.addEventListener("change", e => {
  const key = e.target.dataset && e.target.dataset.taskKey;
  if (key) { state.tasksDone[key] = e.target.checked; save(); renderTracks();
    toast(e.target.checked ? "Action cochée ✓" : "Action décochée"); }
  const accountKey = e.target.dataset && e.target.dataset.accountKey;
  if (accountKey) { state.artistAccounts = state.artistAccounts || {};
    state.artistAccounts[accountKey] = e.target.checked; save(); renderConnections();
    toast(e.target.checked ? "Compte artiste coché ✓" : "Compte décoché"); }
  const visibilityKey = e.target.dataset && e.target.dataset.visibilityKey;
  if (visibilityKey) { state.visibilityDone = state.visibilityDone || {};
    state.visibilityDone[visibilityKey] = e.target.checked; save(); renderVisibility();
    toast(e.target.checked ? "Fait ✓ progression mise à jour" : "Décoché"); }
  const packCheck = e.target.dataset && e.target.dataset.packCheck;
  if (packCheck) { const tid = e.target.dataset.trackId;
    state.packChecks = state.packChecks || {}; state.packChecks[tid] = state.packChecks[tid] || {};
    state.packChecks[tid][packCheck] = e.target.checked; save();
    if (!$("#screen-autopilot").hidden) renderAutopilot(); else renderVisibility();
    toast(e.target.checked ? "Point qualité coché ✓ conformité recalculée" : "Point décoché"); }
  const sunoStatus = e.target.dataset && e.target.dataset.sunoStatus;
  if (sunoStatus) { ensureV6(state);
    const idea = (state.sunoIdeas || []).find(x => x.id === sunoStatus);
    if (idea) { idea.status = e.target.value; save(); renderAutopilot();
      toast("Statut Suno : " + e.target.value + " \u2713"); } }
  const sunoCheck = e.target.dataset && e.target.dataset.sunoCheck;
  if (sunoCheck) { ensureV6(state);
    const idea = (state.sunoIdeas || []).find(x => x.id === e.target.dataset.ideaId);
    if (idea) { idea.checks = idea.checks || {}; idea.checks[sunoCheck] = e.target.checked;
      save(); renderAutopilot();
      toast(e.target.checked ? "Point checklist Suno coché \u2713" : "Point décoché"); } }
  const planKey = e.target.dataset && e.target.dataset.planKey;
  if (planKey) { state.tasksDone[planKey] = e.target.checked; save(); renderPilotage();
    toast(e.target.checked ? "Étape du plan faite ✓" : "Étape décochée"); }
});
document.addEventListener("submit", async e => {
  const form = e.target.closest("[data-form]"); if (!form) return;
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());
  const kind = form.dataset.form, id = form.dataset.id;
  try {
    if (kind === "track") {
      const t = trackById(id); if (!t) return;
      const manual = {};
      for (const k of ["hook", "intention", "conversion", "fit", "exploit"]) { manual[k] = data["score_" + k] ?? ""; delete data["score_" + k]; }
      Object.assign(t, data, { scoreManual: manual }); editingTrack = null; save(); renderTracks(); toast("Titre enregistré ✓");
    } else if (kind === "content") {
      Object.assign(state.contents.find(c => c.id === id), data); editingContent = null; save(); renderContent(); toast("Clip enregistré ✓");
    } else if (kind === "curator") {
      Object.assign(state.curators.find(c => c.id === id), data); editingCurator = null; save(); renderPlaylists(); toast("Entrée enregistrée ✓");
    } else if (kind === "stat") {
      Object.assign(state.stats.find(s => s.id === id), data); editingStat = null; statsTrackId = data.trackId; save(); renderStats(); toast("Relevé enregistré ✓");
    } else if (kind === "experiment") {
      const t = trackById(data.trackId);
      state.experiments = state.experiments || [];
      state.experiments.push(Object.assign({ id: uid(), title: t ? t.title : "", artist: t ? t.artist : "" }, data));
      save(); renderVisibility();
      toast("Expérience enregistrée : l'application apprend de tes résultats ✓");
    } else if (kind === "autopilot-result") {
      ensureV6(state);
      const t = trackById(data.trackId);
      state.autopilotResults.push(Object.assign({ id: uid(), title: t ? t.title : "" }, data));
      save(); renderAutopilot();
      toast("Chiffres réels enregistrés : l'autopilote recalcule les gagnants \u2713");
    } else if (kind === "suno-idea") {
      ensureV6(state);
      state.sunoIdeas.push(Object.assign({ id: uid(), status: "idée", seed: 0, checks: {} }, data));
      save(); renderAutopilot();
      toast("Idée Suno ajoutée : prompt prêt à copier \u2713");
    } else if (kind === "economy-entry") {
      ensureV6(state);
      const t = trackById(data.trackId);
      state.economy.push({ id: uid(), date: data.date || todayISO(), trackId: data.trackId || "",
        trackTitle: t ? t.title : "", platform: data.platform || "Autre", type: data.type || "revenu",
        amount: Math.abs(C.num(data.amount)), label: data.label || "" });
      save(); renderAutopilot();
      toast("Ligne économie ajoutée \u2713 solde recalculé");
    } else if (kind === "login") {
      const res = await supabaseFetch("/auth/v1/token?grant_type=password", { method: "POST",
        body: JSON.stringify({ email: data.email, password: data.password }) });
      localStorage.setItem(SESSION_KEY, JSON.stringify({ access_token: res.access_token, user: res.user, email: data.email }));
      updateSyncState(); renderBackup(); toast("Connecté à Supabase ✓");
    }
  } catch (err) { toast("Erreur : " + err.message); }
});
function updateSyncState() {
  $("#sync-state").textContent = !supabaseConfigured() ? "Mode local — données sur ton téléphone"
    : session() ? "Supabase connecté" : "Supabase configuré — non connecté";
}
save(); updateSyncState(); showScreen("today");
if (catalogToastPending) { catalogToastPending = false; toast("Catalogue DistroKid chargé : 239 titres, liens des 50 récentes complétés ✓"); }
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
