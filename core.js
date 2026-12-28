/* KARMA Music Boost — logique pure, testable sous Node et navigateur. */
(function (root) {
  "use strict";
  const CALENDAR = [
    [-28, "Livraison DistroKid", "Déposer le titre, vérifier métadonnées, pochette, paroles et crédits."],
    [-21, "Pitch Spotify + briefs", "Pitcher dans Spotify for Artists ; préparer le brief Deezer/Apple pour le distributeur."],
    [-14, "Pré-save et teaser 1", "Activer HyperFollow, publier le premier extrait test."],
    [-7, "Date limite Spotify", "Dernier jour pour pitcher et entrer dans le Radar des sorties des abonnés."],
    [-1, "Contrôle final", "Vérifier liens, Canvas, Artist Pick, vidéos et légendes prêtes."],
    [0, "Jour de sortie", "Publier l'annonce, la vidéo YouTube et le premier Short."],
    [1, "Premier relevé", "Noter écoutes, saves, ajouts playlist et résultats des extraits."],
    [3, "Variante gagnante", "Décliner l'extrait qui fonctionne le mieux."],
    [7, "Bilan semaine 1", "Score du titre, playlists obtenues, décision pousser ou ajuster."],
    [14, "Seconde vague", "Relances curateurs (une seule), pont vers un ancien titre."],
    [28, "Bilan du cycle", "Décision finale et préparation du titre suivant."]
  ];
  const num = v => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function addDays(iso, days) {
    if (!iso) return "";
    const d = new Date(iso + "T12:00:00Z"); if (isNaN(d)) return "";
    d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
  }
  function calendarFor(track) {
    if (!track || !track.releaseDate) return [];
    return CALENDAR.map(([offset, label, detail]) => ({
      offset, label, detail, date: addDays(track.releaseDate, offset),
      key: track.id + "|" + offset, trackId: track.id, trackTitle: track.title
    }));
  }
  function median(values) {
    const a = values.filter(v => Number.isFinite(v)).sort((x, y) => x - y);
    if (!a.length) return 0;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function extractScore(c) {
    const views = num(c.views); if (views <= 0) return 0;
    const per1k = (num(c.shares) * 3 + num(c.saves) * 3 + num(c.comments) * 2 + num(c.clicks) * 4 + num(c.followers) * 5) / views * 1000;
    const retention = clamp(num(c.retention), 0, 100);
    return Math.round(clamp(per1k * 1.2 + retention * 0.4, 0, 100));
  }
  function completeness(track, fields) {
    if (!fields.length) return 0;
    return fields.filter(f => String(track[f] ?? "").trim()).length / fields.length * 100;
  }
  /* Score transparent /100 : accroche 25, intention 25, conversion 20, adéquation 15, exploitation 15.
     Chaque composante 0-100 vient des données réelles si présentes, sinon du champ manuel. */
  function trackScore(track, contents, stats) {
    const manual = track.scoreManual || {};
    const mine = (contents || []).filter(c => c.trackId === track.id);
    const tested = mine.filter(c => num(c.views) > 0);
    const hook = tested.length ? Math.max(...tested.map(extractScore)) : clamp(num(manual.hook), 0, 100);
    const myStats = (stats || []).filter(s => s.trackId === track.id)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const latest = myStats[0];
    let intention = clamp(num(manual.intention), 0, 100);
    if (latest && num(latest.listeners) > 0) {
      const rate = (num(latest.saves) + num(latest.playlistAdds) * 1.5) / num(latest.listeners);
      const repeat = num(latest.streams) / num(latest.listeners);
      intention = clamp(rate * 220 + clamp((repeat - 1) * 25, 0, 30) + clamp(num(latest.completion), 0, 100) * 0.25, 0, 100);
    }
    let conversion = clamp(num(manual.conversion), 0, 100);
    const views = mine.reduce((s, c) => s + num(c.views), 0);
    if (views > 0) {
      const clicks = mine.reduce((s, c) => s + num(c.clicks), 0);
      const followers = mine.reduce((s, c) => s + num(c.followers), 0);
      conversion = clamp((clicks / views * 1000) * 2.2 + (followers / views * 1000) * 4, 0, 100);
    }
    const fitAuto = completeness(track, ["genre", "mood", "comparables", "story"]);
    const fit = manual.fit !== "" && manual.fit != null && num(manual.fit) > 0 ? clamp(num(manual.fit), 0, 100) : fitAuto;
    const exploitAuto = completeness(track, ["chorusStart", "hyperfollow", "spotify", "youtube", "story", "genre"]);
    const exploit = manual.exploit !== "" && manual.exploit != null && num(manual.exploit) > 0 ? clamp(num(manual.exploit), 0, 100) : exploitAuto;
    const parts = { hook: Math.round(hook), intention: Math.round(intention), conversion: Math.round(conversion), fit: Math.round(fit), exploit: Math.round(exploit) };
    const total = Math.round(parts.hook * .25 + parts.intention * .25 + parts.conversion * .20 + parts.fit * .15 + parts.exploit * .15);
    const verdict = total >= 75 ? "Prioritaire : pousser 14 jours" : total >= 60 ? "Bon candidat : 2 variantes de plus"
      : total >= 45 ? "Tester un autre angle" : "En réserve : réactiver plus tard";
    return { total, parts, verdict, tested: tested.length, hasStats: !!latest };
  }
  function parseCSV(text) {
    const rows = []; let row = [], cell = "", quoted = false;
    const s = String(text || "").replace(/^\uFEFF/, "");
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (quoted) {
        if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === "," || ch === ";") { row.push(cell.trim()); cell = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && s[i + 1] === "\n") i++;
        row.push(cell.trim()); cell = "";
        if (row.some(c => c !== "")) rows.push(row);
        row = [];
      } else cell += ch;
    }
    row.push(cell.trim()); if (row.some(c => c !== "")) rows.push(row);
    if (!rows.length) return { headers: [], records: [] };
    const headers = rows[0].map(h => h.trim());
    const records = rows.slice(1).map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])));
    return { headers, records };
  }
  function toCSV(headers, records) {
    const esc = v => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return [headers.join(","), ...records.map(r => headers.map(h => esc(r[h])).join(","))].join("\n") + "\n";
  }
  function icsEscape(s) { return String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }
  function buildICS(tasks) {
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//KARMA Music Boost//FR"];
    for (const t of tasks) {
      if (!t.date) continue;
      lines.push("BEGIN:VEVENT", "UID:" + icsEscape(t.key) + "@karma-music-boost",
        "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z",
        "DTSTART;VALUE=DATE:" + t.date.replace(/-/g, ""),
        "SUMMARY:" + icsEscape(t.label + " — " + (t.trackTitle || "")),
        "DESCRIPTION:" + icsEscape(t.detail || ""), "END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    return lines.join("\r\n") + "\r\n";
  }
  function spotifyPitch(track) {
    const bits = [
      `« ${track.title || "Titre"} » de ${track.artist || "Eric James"}${track.genre ? ", " + track.genre : ""}${track.mood ? ", ambiance " + track.mood : ""}.`,
      track.story ? track.story : "Un titre pensé pour être retenu dès le refrain et réécouté.",
      track.comparables ? `Pour les auditeurs de ${track.comparables}.` : "",
      track.releaseDate ? `Sortie le ${track.releaseDate}, campagne clips courts TikTok/Reels/Shorts et pré-save HyperFollow.` : "Campagne clips courts et pré-save HyperFollow."
    ].filter(Boolean).join(" ");
    return bits.length <= 500 ? bits : bits.slice(0, 497).trimEnd() + "…";
  }
  function distributorBrief(track) {
    return [
      "BRIEF PITCH DISTRIBUTEUR (Deezer / Apple Music)",
      `Titre phare : ${track.title || ""} — ${track.artist || ""}`,
      `Date de sortie : ${track.releaseDate || "à fixer"} | Genre : ${track.genre || ""} | Ambiance : ${track.mood || ""}`,
      `ISRC : ${track.isrc || "à compléter"} | UPC : ${track.upc || "à compléter"}`,
      `Histoire : ${track.story || ""}`,
      `Artistes comparables : ${track.comparables || ""}`,
      "Plan : pitch Spotify J-21, pré-save HyperFollow, 3 extraits testés TikTok/Reels/Shorts, vidéo YouTube, playlists personnelles, curateurs indépendants ciblés.",
      `Lien d'écoute : ${track.hyperfollow || track.spotify || "à compléter"}`
    ].join("\n");
  }
  function curatorMessage(track, curator) {
    return `Bonjour${curator && curator.name ? " " + curator.name : ""}, je suis ${track.artist || "Eric James"}. ` +
      `Je vous propose « ${track.title || ""} »${track.genre ? " (" + track.genre + ")" : ""} pour votre playlist${curator && curator.playlist ? " « " + curator.playlist + " »" : ""}, ` +
      `car son ambiance${track.mood ? " " + track.mood : ""} semble cohérente avec votre sélection. ` +
      `Écoute : ${track.hyperfollow || track.spotify || "[lien]"}. Aucune contrepartie, juste votre avis. Merci !`;
  }
  function socialCaptions(track) {
    const link = track.hyperfollow || "[lien HyperFollow]";
    return {
      tiktok: `Ce refrain ne te lâchera plus. « ${track.title || ""} » — ${track.artist || ""}. Écoute complète via le lien en bio. ${link}`,
      instagram: `« ${track.title || ""} » est là. ${track.story || "Une chanson à écouter jusqu'au bout."} Lien en bio pour toutes les plateformes.`,
      youtube: `${track.artist || ""} — ${track.title || ""} (clip officiel). Écouter partout : ${link}`
    };
  }
  function creativePrompts(track) {
    return {
      chatgpt: `Crée une image verticale 9:16 lumineuse et colorée pour promouvoir la chanson « ${track.title || ""} » de ${track.artist || "Eric James"} (${track.genre || "pop"}, ambiance ${track.mood || "joyeuse"}). Histoire : ${track.story || "un moment de vie qui donne envie de chanter"}. Personnage entier avec marges, aucun texte, aucun membre coupé, qualité dessin animé haut de gamme.`,
      loremotion: `Animation verticale 9:16, mouvement fluide et naturel, personnage entier avec marges : ${track.story || "le chanteur avance en souriant vers la caméra pendant le refrain"}. Ambiance ${track.mood || "lumineuse"}, couleurs vives, aucun texte, aucun sous-titre, boucle propre de 7 secondes sur le refrain.`
    };
  }
  /* ---------- V2 : Pilotage autonome (données réelles uniquement) ---------- */
  const LINK_FIELDS = [["hyperfollow", "HyperFollow"], ["spotify", "Spotify"], ["deezer", "Deezer"],
    ["apple", "Apple Music"], ["youtube", "YouTube"]];
  const PITCHED_STATUSES = ["Pitché", "Pré-save ouvert", "Sorti (catalogue)"];
  const daysBetween = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);
  const activeTracks = state => (state.tracks || []).filter(t => t.status !== "En pause");
  function priorityTrack(state) {
    const list = activeTracks(state).map(t => ({ track: t, score: trackScore(t, state.contents, state.stats) }))
      .sort((a, b) => b.score.total - a.score.total);
    return list[0] || null;
  }
  function pitchDone(state, t) {
    return PITCHED_STATUSES.includes(t.status) || !!(state.tasksDone || {})[t.id + "|-21"];
  }
  function latestStat(state, trackId) {
    return (state.stats || []).filter(s => s.trackId === trackId)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;
  }
  function testedClips(state, trackId) {
    return (state.contents || []).filter(c => c.trackId === trackId && num(c.views) > 0);
  }
  /* Score de santé /100 : liens 25, pitchs 20, clips testés 20, stats fraîches 20, curateurs 15. */
  function healthScore(state, today) {
    const tracks = activeTracks(state);
    const n = Math.max(1, tracks.length);
    const linkRatio = tracks.reduce((s, t) => s + completeness(t, LINK_FIELDS.map(f => f[0])) / 100, 0) / n;
    const pitchRatio = tracks.filter(t => pitchDone(state, t)).length / n;
    const clipRatio = tracks.reduce((s, t) => s + Math.min(3, testedClips(state, t.id).length) / 3, 0) / n;
    const statRatio = tracks.reduce((s, t) => {
      const last = latestStat(state, t.id);
      if (!last || !last.date) return s;
      const age = daysBetween(last.date, today);
      return s + (age <= 14 ? 1 : age <= 35 ? 0.5 : 0.2);
    }, 0) / n;
    const contacted = (state.curators || []).filter(c => c.kind !== "personnelle" &&
      c.status && c.status !== "À contacter").length;
    const curatorRatio = Math.min(1, contacted / 5);
    const parts = [
      { key: "liens", label: "Liens plateformes complétés", points: Math.round(linkRatio * 25), max: 25,
        detail: "HyperFollow, Spotify, Deezer, Apple et YouTube remplis pour chaque titre actif." },
      { key: "pitchs", label: "Pitchs faits", points: Math.round(pitchRatio * 20), max: 20,
        detail: "Titre pitché, pré-save ouvert ou déjà sorti, ou case pitch du calendrier cochée." },
      { key: "clips", label: "Clips testés", points: Math.round(clipRatio * 20), max: 20,
        detail: "Objectif : 3 extraits publiés avec des vues saisies par titre actif." },
      { key: "stats", label: "Statistiques à jour", points: Math.round(statRatio * 20), max: 20,
        detail: "Un relevé de moins de 14 jours par titre donne le plein de points." },
      { key: "curateurs", label: "Curateurs suivis", points: Math.round(curatorRatio * 15), max: 15,
        detail: contacted + " curateur(s) contacté(s) sur un objectif de 5, sans placement payé." }
    ];
    const total = parts.reduce((s, p) => s + p.points, 0);
    const verdict = total >= 80 ? "Machine bien réglée : pousse le titre prioritaire."
      : total >= 55 ? "Bonne base : corrige les manques ci-dessous un par un."
      : total >= 30 ? "Démarrage : complète d'abord les liens et un premier test de clip."
      : "Presque rien n'est encore branché : commence par la prochaine meilleure action.";
    return { total, parts, verdict };
  }
  function diagnostics(state, today) {
    const out = [];
    for (const t of activeTracks(state)) {
      const missing = LINK_FIELDS.filter(([f]) => !String(t[f] ?? "").trim()).map(([, l]) => l);
      if (missing.length) out.push({ severity: missing.includes("HyperFollow") ? "haute" : "moyenne", screen: "connections",
        title: "Liens absents — « " + (t.title || "Sans titre") + " »",
        detail: "Il manque : " + missing.join(", ") + ". Ouvre Connexions, copie les liens depuis DistroKid et colle-les : ils se rangent tout seuls." });
      if (t.releaseDate && !pitchDone(state, t)) {
        const pitchDay = addDays(t.releaseDate, -21), limitDay = addDays(t.releaseDate, -7);
        if (limitDay < today && t.releaseDate >= today) out.push({ severity: "haute", screen: "tracks",
          title: "Pitch Spotify en retard — « " + (t.title || "Sans titre") + " »",
          detail: "La date limite J-7 (" + limitDay + ") est passée et la sortie est le " + t.releaseDate + ". Pitch immédiatement si Spotify for Artists le permet encore." });
        else if (pitchDay <= today && t.releaseDate >= today) out.push({ severity: "haute", screen: "tracks",
          title: "Pitch à faire maintenant — « " + (t.title || "Sans titre") + " »",
          detail: "Le jour de pitch J-21 (" + pitchDay + ") est atteint, sortie le " + t.releaseDate + ". Date limite Spotify : " + limitDay + "." });
      }
      if (!t.releaseDate && t.status !== "Sorti (catalogue)" && t.status !== "En cours de traitement") out.push({ severity: "moyenne", screen: "tracks",
        title: "Pas de date de sortie — « " + (t.title || "Sans titre") + " »",
        detail: "Sans date, pas de calendrier J-28 → J+28 ni d'échéance de pitch." });
      const tested = testedClips(state, t.id).length;
      if (!tested) out.push({ severity: "haute", screen: "content",
        title: "Aucun clip testé — « " + (t.title || "Sans titre") + " »",
        detail: "Publie un premier extrait (Hook Lab ci-dessous), puis saisis ses vues dans Contenu." });
      else if (tested < 3) out.push({ severity: "moyenne", screen: "content",
        title: tested + " clip(s) testé(s) sur 3 — « " + (t.title || "Sans titre") + " »",
        detail: "Il manque " + (3 - tested) + " angle(s) pour comparer avant de décider." });
      const last = latestStat(state, t.id);
      if (!last) out.push({ severity: "moyenne", screen: "stats",
        title: "Aucune statistique — « " + (t.title || "Sans titre") + " »",
        detail: "Ajoute un relevé Spotify for Artists (écoutes, auditeurs, saves) dans Stats." });
      else if (daysBetween(last.date, today) > 14) out.push({ severity: "moyenne", screen: "stats",
        title: "Stats vieilles — « " + (t.title || "Sans titre") + " »",
        detail: "Dernier relevé le " + last.date + " (" + daysBetween(last.date, today) + " jours). Un relevé par semaine suffit." });
    }
    const due = (state.curators || []).filter(c => c.kind !== "personnelle" && c.followDate &&
      c.followDate <= today && ["Envoyé", "À relancer"].includes(c.status));
    for (const c of due) out.push({ severity: "moyenne", screen: "playlists",
      title: "Relance curateur due — " + (c.name || c.playlist || "curateur"),
      detail: "Relance prévue le " + c.followDate + ". Une seule relance, puis on arrête." });
    const contacted = (state.curators || []).filter(c => c.kind !== "personnelle" &&
      c.status && c.status !== "À contacter").length;
    if (!contacted) out.push({ severity: "basse", screen: "playlists",
      title: "Aucun curateur contacté",
      detail: "Choisis jusqu'à 5 playlists indépendantes cohérentes avec ton genre. Aucun placement payé garanti." });
    const rank = { haute: 0, moyenne: 1, basse: 2 };
    return out.sort((a, b) => rank[a.severity] - rank[b.severity]).slice(0, 12);
  }
  function nextBestAction(state, today) {
    const diags = diagnostics(state, today);
    const urgent = diags.find(d => d.severity === "haute");
    if (urgent) return { title: urgent.title, detail: urgent.detail, screen: urgent.screen, cta: "Faire cette action" };
    const top = priorityTrack(state);
    if (!top) return { title: "Ajoute ton premier titre", detail: "Crée un titre dans Titres pour démarrer le pilotage.", screen: "tracks", cta: "Ouvrir Titres" };
    const winner = winningClip(state);
    if (winner) return { title: "Décline l'extrait gagnant de « " + (top.track.title || "") + " »",
      detail: "« " + (winner.clip.title || winner.clip.hook) + " » marque " + winner.score + "/100. Refais le même angle avec une nouvelle première seconde, puis saisis ses résultats.",
      screen: "content", cta: "Ouvrir Contenu" };
    if (diags.length) return { title: diags[0].title, detail: diags[0].detail, screen: diags[0].screen, cta: "Faire cette action" };
    return { title: "Pousse « " + (top.track.title || "") + " » cette semaine",
      detail: "Tout est branché. Publie une variante de l'extrait gagnant et mets à jour tes playlists personnelles.",
      screen: "content", cta: "Ouvrir Contenu" };
  }
  function winningClip(state) {
    const tested = (state.contents || []).filter(c => num(c.views) > 0);
    if (!tested.length) return null;
    const clip = tested.reduce((a, b) => extractScore(b) > extractScore(a) ? b : a);
    const track = (state.tracks || []).find(t => t.id === clip.trackId) || null;
    return { clip, track, score: extractScore(clip) };
  }
  function recommendations(state, today) {
    const top = priorityTrack(state);
    const winner = winningClip(state);
    const anyStats = (state.stats || []).length > 0;
    const anyTested = (state.contents || []).some(c => num(c.views) > 0);
    const missingData = [];
    if (!anyTested) missingData.push("Saisis les résultats d'au moins 1 clip publié (vues, partages, saves, clics) dans Contenu : sans ça, impossible de savoir quel extrait gagne.");
    if (!anyStats) missingData.push("Ajoute 1 relevé de stats (écoutes, auditeurs, saves, ajouts playlist) dans Stats : sans ça, l'intention des auditeurs est inconnue.");
    if (top && !String(top.track.hyperfollow || "").trim()) missingData.push("Colle le lien HyperFollow de « " + (top.track.title || "") + " » dans Connexions pour mesurer la conversion des clips.");
    const reasons = [];
    if (top) {
      const p = top.score.parts;
      reasons.push("Score global " + top.score.total + "/100, le plus élevé du catalogue actif.");
      if (p.hook >= 60) reasons.push("Accroche forte (" + p.hook + "/100) : les extraits retiennent et font réagir.");
      if (p.intention >= 60) reasons.push("Intention forte (" + p.intention + "/100) : saves et réécoutes suivent.");
      if (p.conversion >= 60) reasons.push("Conversion forte (" + p.conversion + "/100) : les clips envoient vers l'écoute.");
      if (!reasons.length || top.score.total < 45) reasons.push("Aucun signal fort pour l'instant : c'est un candidat à tester, pas encore à pousser fort.");
    }
    const redo = [], stop = [];
    if (winner) {
      redo.push("Refaire l'angle gagnant « " + (winner.clip.title || winner.clip.hook) + " » (" + winner.score + "/100) en 2 variantes : même refrain, première seconde différente.");
      const weak = (state.contents || []).filter(c => num(c.views) >= 100 && extractScore(c) < Math.max(15, winner.score / 3));
      for (const c of weak.slice(0, 3)) stop.push("Arrêter l'angle « " + (c.title || c.hook) + " » (" + extractScore(c) + "/100 malgré " + num(c.views) + " vues) : il ne convertit pas.");
    }
    if (top && top.score.parts.hook >= 60 && top.score.parts.conversion < 35)
      redo.push("L'accroche marche mais la conversion est faible : mets le lien HyperFollow en bio et dis-le dans le clip.");
    if (top && top.score.parts.intention >= 60 && testedClips(state, top.track.id).length < 3)
      redo.push("Les auditeurs aiment le titre : teste les angles de clip manquants pour trouver celui qui les amène.");
    for (const t of activeTracks(state)) {
      const s = trackScore(t, state.contents, state.stats);
      if (top && t.id !== top.track.id && s.total < 45 && (testedClips(state, t.id).length || latestStat(state, t.id)))
        stop.push("Mettre « " + (t.title || "") + " » en réserve (" + s.total + "/100 avec données réelles) et concentrer l'effort sur le titre prioritaire.");
    }
    return {
      push: top ? { trackId: top.track.id, title: top.track.title || "", score: top.score.total,
        verdict: top.score.verdict, reasons } : null,
      winner: winner ? { clipId: winner.clip.id, title: winner.clip.title || winner.clip.hook,
        hook: winner.clip.hook, platform: winner.clip.platform, score: winner.score,
        trackTitle: winner.track ? winner.track.title : "" } : null,
      redo, stop, missingData,
      enoughData: anyTested && anyStats
    };
  }
  /* Hook Lab : accroches régénérables, adaptées au titre, sans donnée inventée. */
  function hookLab(track, seed) {
    const t = track || {};
    const title = t.title || "ce titre", artist = t.artist || "Eric James";
    const mood = t.mood || "qui donne le sourire", genre = t.genre || "pop";
    const story = String(t.story || "").trim().replace(/\s+/g, " ");
    const storyBit = story ? story.slice(0, 90).replace(/[.!?…]+$/, "") : "";
    const pick = (arr, salt) => arr[Math.abs((seed | 0) + salt) % arr.length];
    const formulas = [
      ["Question", [
        "Tu connais une chanson " + genre + " qui te remet de bonne humeur en 3 secondes ?",
        "Et si « " + title + " » devenait ton refrain de la semaine ?",
        "Pourquoi ce refrain de " + artist + " reste dans la tête toute la journée ?",
        "Tu écoutes quoi quand tu as besoin d'énergie, toi ? Moi, ça."]],
      ["Erreur", [
        "L'erreur : passer « " + title + " » avant le refrain. Attends 5 secondes.",
        "Ne fais pas comme moi : n'écoute pas ce refrain avant de dormir, il ne te lâchera plus.",
        "Tu cherches de la " + genre + " sans âme ? Ce n'est pas ici. Écoute plutôt ça.",
        "Arrête de scroller : les 3 prochaines secondes valent le détour."]],
      ["Résultat d'abord", [
        "Voilà le refrain. « " + title + " », " + artist + ". Le reste du titre est encore mieux.",
        "On commence par le meilleur : le refrain de « " + title + " ».",
        "Pas d'intro interminable : directement le moment qui accroche.",
        "C'est ce passage-là que tout le monde réécoute."]],
      ["Nombre précis", [
        "3 secondes pour décider si « " + title + " » te plaît. Chrono lancé.",
        "1 refrain, 0 temps mort : « " + title + " » de " + artist + ".",
        "7 jours que ce refrain tourne en boucle chez moi. À ton tour.",
        "2 écoutes suffisent pour le chanter toute la journée."]],
      ["Désaccord", [
        "On m'a dit que la " + genre + " joyeuse, ça ne marchait plus. Écoute ça et dis-moi.",
        "« Les refrains simples, c'est fini. » Vraiment ? Écoute « " + title + " ».",
        "Pas besoin d'un gros label pour un refrain qui reste. La preuve.",
        "Tu penses que tout se ressemble ? Ce titre va te faire changer d'avis."]],
      ["Histoire", storyBit ? [
        storyBit + ". C'est exactement de ça que parle « " + title + " ».",
        "Derrière « " + title + " », il y a ça : " + storyBit.charAt(0).toLowerCase() + storyBit.slice(1) + ".",
        "Cette chanson est née d'un vrai moment : " + storyBit.charAt(0).toLowerCase() + storyBit.slice(1) + "."]
        : ["Ambiance " + mood + " : « " + title + " » de " + artist + ", à écouter jusqu'au bout.",
           "Un titre " + mood + ", fait pour être réécouté : « " + title + " ».",
           "Si tu aimes les chansons " + mood + "s, reste 10 secondes."]]
    ];
    return formulas.map(([type, variants], i) => ({ type, text: pick(variants, i * 7) }));
  }
  /* Plan 28 jours daté, généré depuis l'état réel du titre prioritaire. */
  function plan28(state, track, startDate) {
    if (!track || !startDate) return [];
    const tested = testedClips(state, track.id).length;
    const winner = winningClip(state);
    const ownWinner = winner && winner.clip.trackId === track.id ? winner : null;
    const missingLinks = LINK_FIELDS.filter(([f]) => !String(track[f] ?? "").trim()).map(([, l]) => l);
    const contacted = (state.curators || []).filter(c => c.kind !== "personnelle" &&
      c.status && c.status !== "À contacter").length;
    const steps = [
      [0, missingLinks.length ? "Compléter les liens du titre" : "Vérifier les liens du titre",
        missingLinks.length ? "Il manque : " + missingLinks.join(", ") + ". Ouvre Connexions, copie-les depuis DistroKid / HyperFollow et colle-les : ils se rangent tout seuls."
          : "Ouvre chaque lien (HyperFollow, Spotify, Deezer, Apple, YouTube) pour vérifier qu'il marche."],
      [1, tested ? "Publier une variante de l'extrait qui marche" : "Publier l'extrait test n°1 (refrain immédiat)",
        "Utilise le Hook Lab, filme ou anime 7 à 15 secondes sur le refrain, lien HyperFollow en bio."],
      [2, "Publier l'extrait test n°2 (phrase-histoire)", "Autre première seconde, même refrain. Saisis les vues du n°1 dans Contenu."],
      [3, "Publier l'extrait test n°3 (performance)", "Face caméra ou animation, énergie maximale. Saisis les résultats des n°1 et n°2."],
      [5, contacted >= 5 ? "Suivre les réponses des curateurs" : "Contacter jusqu'à 5 curateurs ciblés",
        "Playlists indépendantes cohérentes avec ton genre, message copiable dans Playlists. Aucun placement payé."],
      [7, "Relevé de stats semaine 1 + décision",
        ownWinner ? "L'extrait gagnant actuel marque " + ownWinner.score + "/100 : décline-le. Ajoute le relevé dans Stats."
          : "Ajoute le relevé Spotify for Artists dans Stats et regarde quel extrait gagne dans Pilotage."],
      [10, "Mettre à jour tes 3 playlists personnelles", "Titre prioritaire tôt dans la playlist, un ancien titre plus loin, 70 % d'artistes compatibles."],
      [14, "Relevé semaine 2 + 2 variantes de l'angle gagnant", "Même angle, nouvelles premières secondes. Compare au score, pas seulement aux vues."],
      [17, "Relance unique des curateurs sans réponse", "Une seule relance polie, puis on arrête. Note les réponses dans Playlists."],
      [21, "Pont vers un ancien titre", "Un clip qui relie le titre prioritaire à un titre du catalogue pour faire circuler les auditeurs."],
      [24, "Dernier test d'angle si le score stagne", "Si aucun extrait ne dépasse les autres, teste une accroche Hook Lab jamais utilisée."],
      [28, "Bilan du cycle et décision", "Relevé final, score du titre : pousser encore 14 jours, ajuster, ou passer au titre suivant."]
    ];
    return steps.map(([offset, label, detail]) => ({
      offset, label, detail, date: addDays(startDate, offset),
      key: track.id + "|plan28|" + startDate + "|" + offset, trackId: track.id, trackTitle: track.title
    }));
  }
  /* ---------- V3 : Connexion DistroKid (liens officiels, aucun mot de passe) ----------
     DistroKid n'a pas d'API publique : on relie par liens directs, détection
     automatique des liens collés et génération de recherches officielles. */
  const ALL_LINK_FIELDS = [["hyperfollow", "HyperFollow"], ["spotify", "Spotify"], ["deezer", "Deezer"],
    ["apple", "Apple Music"], ["youtube", "YouTube"], ["tiktok", "TikTok"], ["instagram", "Instagram"]];
  const DOMAIN_FIELDS = [
    [/(^|\.)spotify\.com$/, "spotify", "Spotify"],
    [/(^|\.)deezer\.com$/, "deezer", "Deezer"],
    [/(^|\.)deezer\.page\.link$/, "deezer", "Deezer"],
    [/(^|\.)music\.apple\.com$/, "apple", "Apple Music"],
    [/(^|\.)youtube\.com$/, "youtube", "YouTube"],
    [/(^|\.)youtu\.be$/, "youtube", "YouTube"],
    [/(^|\.)tiktok\.com$/, "tiktok", "TikTok"],
    [/(^|\.)instagram\.com$/, "instagram", "Instagram"]
  ];
  function normalizeUrl(raw) {
    let s = String(raw ?? "").trim().replace(/[)\].,;!?]+$/, "");
    if (!s) return "";
    if (!/^https?:\/\//i.test(s)) s = "https://" + s.replace(/^\/+/, "");
    try { return new URL(s).href; } catch (e) { return ""; }
  }
  /* Détecte la plateforme d'un lien collé. field = champ du titre où le ranger,
     ou null si reconnu mais non rangeable (page DistroKid) / inconnu. */
  function detectPlatform(raw) {
    const url = normalizeUrl(raw);
    if (!url) return { url: "", field: null, label: "Lien illisible", known: false };
    const u = new URL(url), host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "distrokid.com" || host.endsWith(".distrokid.com")) {
      if (/hyperfollow/i.test(u.pathname)) return { url, field: "hyperfollow", label: "HyperFollow", known: true };
      return { url, field: null, label: "DistroKid", known: true };
    }
    for (const [re, field, label] of DOMAIN_FIELDS)
      if (re.test(host)) return { url, field, label, known: true };
    return { url, field: null, label: host, known: false };
  }
  /* Extrait tous les liens d'un texte collé (un par ligne ou mélangés au texte). */
  function extractLinks(text) {
    const found = String(text ?? "").match(/https?:\/\/[^\s<>"']+|www\.[^\s<>"']+/gi) || [];
    return found.map(normalizeUrl).filter(Boolean);
  }
  function classifyLinks(text) {
    return extractLinks(text).map(detectPlatform);
  }
  /* Range les liens collés dans les bons champs. Pure : ne modifie pas l'original. */
  function applyLinks(track, text) {
    const next = Object.assign({}, track || {});
    const results = [], unknown = [];
    for (const item of classifyLinks(text)) {
      if (item.field) {
        const replaced = !!String(next[item.field] || "").trim() && next[item.field] !== item.url;
        next[item.field] = item.url;
        results.push({ field: item.field, label: item.label, url: item.url, replaced });
      } else unknown.push(item);
    }
    return { track: next, results, unknown };
  }
  /* Pastilles d'état de connexion d'un titre (lien présent / absent). */
  function linkStatus(track) {
    return ALL_LINK_FIELDS.map(([field, label]) => {
      const url = String((track || {})[field] ?? "").trim();
      return { field, label, url, present: !!url };
    });
  }
  /* Recherches officielles par plateforme pour retrouver le titre en un tap. */
  function searchLinks(track) {
    const q = encodeURIComponent(((track && track.artist) || "") + " " + ((track && track.title) || ""));
    const qPlus = encodeURIComponent(((track && track.artist) || "") + " " + ((track && track.title) || "")).replace(/%20/g, "+");
    return [
      { field: "spotify", label: "Chercher sur Spotify", url: "https://open.spotify.com/search/" + q },
      { field: "deezer", label: "Chercher sur Deezer", url: "https://www.deezer.com/search/" + q },
      { field: "apple", label: "Chercher sur Apple Music", url: "https://music.apple.com/fr/search?term=" + q },
      { field: "youtube", label: "Chercher sur YouTube", url: "https://www.youtube.com/results?search_query=" + qPlus },
      { field: "tiktok", label: "Chercher sur TikTok", url: "https://www.tiktok.com/search?q=" + q }
    ];
  }
  /* Pack de liens propre à partager. Chaîne vide si aucun lien connu. */
  function linkPack(track) {
    const present = linkStatus(track).filter(l => l.present);
    if (!present.length) return "";
    const head = "🎵 « " + ((track && track.title) || "Titre") + " » — " + ((track && track.artist) || "Eric James");
    return [head, "Écouter partout :", ...present.map(l => "• " + l.label + " : " + l.url)].join("\n");
  }
  /* ---------- V4 : moteur de visibilité autonome ----------
     Catalogue massif, potentiel, contenu, calendrier, apprentissage et file
     DistroKid. Tout est calculé depuis les données saisies/importées : aucun
     chiffre inventé, aucune publication automatique. */
  const normKey = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const pickField = (r, names) => {
    for (const n of names) if (r && r[n] != null && String(r[n]).trim() !== "") return String(r[n]).trim();
    return "";
  };
  function normalizeCatalogRecord(record) {
    const r = record || {};
    const dateRaw = pickField(r, ["releaseDate", "date", "release_date", "dateSortie", "sortie"]);
    const date = /^\d{4}-\d{2}-\d{2}/.test(dateRaw) ? dateRaw.slice(0, 10) : "";
    return {
      title: pickField(r, ["title", "titre", "name", "nom"]),
      artist: pickField(r, ["artist", "artiste", "artistName"]) || "Eric James",
      catalogRank: num(r.catalogRank || r.rank || r.rang) || "",
      status: pickField(r, ["status", "statut"]) || "Sorti (catalogue)",
      releaseDate: date,
      genre: pickField(r, ["genre"]), mood: pickField(r, ["mood", "ambiance"]),
      story: pickField(r, ["story", "histoire"]), comparables: pickField(r, ["comparables", "artistesComparables"]),
      isrc: pickField(r, ["isrc", "ISRC"]).toUpperCase().replace(/[^A-Z0-9]/g, ""),
      upc: pickField(r, ["upc", "UPC"]).replace(/[^0-9]/g, ""),
      chorusStart: pickField(r, ["chorusStart", "refrain", "chorus"]),
      hyperfollow: pickField(r, ["hyperfollow", "hyperFollow", "lienHyperfollow"]),
      spotify: pickField(r, ["spotify", "lienSpotify"]), deezer: pickField(r, ["deezer", "lienDeezer"]),
      apple: pickField(r, ["apple", "appleMusic", "lienApple"]), youtube: pickField(r, ["youtube", "lienYoutube"]),
      tiktok: pickField(r, ["tiktok", "lienTiktok"]), instagram: pickField(r, ["instagram", "lienInstagram"])
    };
  }
  function catalogIdentity(track) {
    const isrc = String((track || {}).isrc || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    return isrc ? "isrc:" + isrc : "ta:" + normKey(track && track.title) + "|" + normKey(track && track.artist);
  }
  /* Fusionne un catalogue importé sans dupliquer : ISRC d'abord, sinon titre+artiste.
     Les champs non vides importés complètent/actualisent la fiche existante. */
  function mergeCatalog(existing, records, idFactory, options) {
    const fillOnly = !!(options && options.fillOnly);
    const tracks = (existing || []).map(t => Object.assign({}, t));
    const byIdentity = new Map(tracks.map(t => [catalogIdentity(t), t]));
    const seenImport = new Set();
    let added = 0, updated = 0, skipped = 0;
    (records || []).forEach((raw, index) => {
      const rec = normalizeCatalogRecord(raw);
      if (!rec.title) { skipped++; return; }
      const identity = catalogIdentity(rec);
      if (seenImport.has(identity)) { skipped++; return; }
      seenImport.add(identity);
      const found = byIdentity.get(identity);
      if (found) {
        let changed = false;
        for (const [k, v] of Object.entries(rec)) {
          if (!v || found[k] === v) continue;
          /* fillOnly : on complète les champs vides sans écraser les données
             saisies par l'utilisateur ; le rang catalogue, lui, se met à jour. */
          if (fillOnly && k !== "catalogRank" && String(found[k] ?? "").trim() !== "") continue;
          found[k] = v; changed = true;
        }
        if (changed) updated++; else skipped++;
      } else {
        const track = Object.assign({}, rec, {
          id: idFactory ? idFactory(rec, index) : "catalog-" + identity.replace(/[^a-z0-9]+/gi, "-"),
          scoreManual: { hook: "", intention: "", conversion: "", fit: "", exploit: "" }
        });
        tracks.push(track); byIdentity.set(identity, track); added++;
      }
    });
    return { tracks, added, updated, skipped, total: tracks.length };
  }
  /* Migration unique du catalogue DistroKid réel : corrige les deux anciens
     titres de départ (artiste provisoire) pour les fusionner sans doublon,
     puis complète sans écraser les données déjà saisies. */
  const SEED_ALIASES = [
    { title: "j ai longtemps cru", from: "s1 p rx", to: "SEMPER REX" },
    { title: "enjoy your life", from: "eric james", to: "KarManoX" }
  ];
  function migrateCatalog(existing, records, idFactory) {
    const prepared = (existing || []).map(t => {
      const copy = Object.assign({}, t);
      const alias = SEED_ALIASES.find(a =>
        normKey(copy.title) === a.title && normKey(copy.artist) === a.from);
      if (alias) copy.artist = alias.to;
      return copy;
    });
    return mergeCatalog(prepared, records, idFactory, { fillOnly: true });
  }
  function visibilityScore(track, state, today) {
    const t = track || {}, s = state || {};
    let freshness = 5, freshnessLabel = "Date inconnue";
    if (t.releaseDate) {
      const age = daysBetween(t.releaseDate, today);
      if (age < 0) { freshness = age >= -28 ? 25 : 18; freshnessLabel = "Sortie à venir"; }
      else if (age <= 7) { freshness = 25; freshnessLabel = "Sortie très récente"; }
      else if (age <= 30) { freshness = 22; freshnessLabel = "Sortie récente"; }
      else if (age <= 90) { freshness = 16; freshnessLabel = "Encore frais"; }
      else if (age <= 365) { freshness = 10; freshnessLabel = "Catalogue de l'année"; }
      else { freshness = 5; freshnessLabel = "Ancien catalogue à réactiver"; }
    } else if (num(t.catalogRank) > 0) {
      /* Pas de date inventée : le rang DistroKid (1 = plus récent) donne la récence. */
      const rank = num(t.catalogRank);
      freshness = rank <= 10 ? 20 : rank <= 30 ? 16 : rank <= 90 ? 12 : rank <= 180 ? 8 : 5;
      freshnessLabel = "Récence catalogue DistroKid (rang " + rank + ")";
    }
    const links = Math.round(completeness(t, ALL_LINK_FIELDS.map(f => f[0])) / 100 * 20);
    const clips = (s.contents || []).filter(c => c.trackId === t.id);
    const tested = clips.filter(c => num(c.views) > 0);
    const clipViews = clips.reduce((sum, c) => sum + num(c.views), 0);
    const clipPoints = Math.round(clamp(Math.min(3, tested.length) / 3 * 8 +
      (clipViews > 0 ? clamp(Math.log10(clipViews + 1) / 5, 0, 1) * 12 : 0), 0, 20));
    const last = latestStat(s, t.id);
    const streams = last ? num(last.streams) : 0;
    const saveRate = last && num(last.listeners) > 0 ? num(last.saves) / num(last.listeners) : 0;
    const statsPoints = Math.round(clamp((streams > 0 ? clamp(Math.log10(streams + 1) / 5, 0, 1) * 14 : 0) +
      clamp(saveRate * 40, 0, 6), 0, 20));
    const pitchPoints = pitchDone(s, t) ? 8 : 0;
    const playlistPoints = last && num(last.playlistAdds) > 0 ? 7 : 0;
    const parts = [
      { key: "fraicheur", label: "Fraîcheur", points: freshness, max: 25, detail: freshnessLabel },
      { key: "liens", label: "Liens complets", points: links, max: 20,
        detail: linkStatus(t).filter(l => l.present).length + "/" + ALL_LINK_FIELDS.length + " liens présents" },
      { key: "clips", label: "Clips et vues", points: clipPoints, max: 20,
        detail: tested.length + " clip(s) testé(s), " + clipViews + " vues suivies" },
      { key: "stats", label: "Stats streaming", points: statsPoints, max: 20,
        detail: last ? streams + " écoutes au dernier relevé" : "Aucun relevé saisi" },
      { key: "pitchPlaylist", label: "Pitch + playlist", points: pitchPoints + playlistPoints, max: 15,
        detail: (pitchPoints ? "Pitch/statut prêt" : "Pitch non confirmé") + " · " +
          (playlistPoints ? "ajouts playlist relevés" : "aucun ajout playlist relevé") }
    ];
    const total = parts.reduce((sum, p) => sum + p.points, 0);
    return { total, parts, clipViews, testedClips: tested.length,
      verdict: total >= 75 ? "À pousser maintenant" : total >= 55 ? "Fort potentiel"
        : total >= 35 ? "À tester" : "À brancher avant de pousser" };
  }
  function rankedCatalog(state, today) {
    return activeTracks(state || {}).map(track => ({ track, visibility: visibilityScore(track, state, today) }))
      .sort((a, b) => b.visibility.total - a.visibility.total ||
        String(b.track.releaseDate || "").localeCompare(String(a.track.releaseDate || "")) ||
        (num(a.track.catalogRank) || 9999) - (num(b.track.catalogRank) || 9999) ||
        String(a.track.title || "").localeCompare(String(b.track.title || "")));
  }
  function catalogQuery(state, options, today) {
    const o = options || {}, q = normKey(o.query || "");
    let rows = rankedCatalog(state, today).filter(({ track }) =>
      (!o.artist || o.artist === "Tous" || track.artist === o.artist) &&
      (!o.status || o.status === "Tous" || track.status === o.status) &&
      (!q || normKey([track.title, track.artist, track.genre, track.isrc, track.upc].join(" ")).includes(q)));
    if (o.sort === "date") rows.sort((a, b) =>
      String(b.track.releaseDate || "").localeCompare(String(a.track.releaseDate || "")) ||
      (num(a.track.catalogRank) || 9999) - (num(b.track.catalogRank) || 9999));
    else if (o.sort === "title") rows.sort((a, b) => String(a.track.title || "").localeCompare(String(b.track.title || "")));
    const offset = Math.max(0, num(o.offset)), limit = Math.max(1, num(o.limit) || 30);
    return { total: rows.length, items: rows.slice(offset, offset + limit),
      artists: [...new Set((state.tracks || []).map(t => t.artist).filter(Boolean))].sort() };
  }
  const hashtag = s => "#" + normKey(s).replace(/\s+/g, "");
  function contentPack(track, seed) {
    const t = track || {}, hooks = hookLab(t, seed || 0).slice(0, 3);
    const link = t.hyperfollow || t.spotify || "[ajoute le lien HyperFollow dans Connexions]";
    const tags = [...new Set([hashtag(t.artist || "Eric James"), hashtag(t.genre || "musique"),
      hashtag(t.mood || "bonne humeur"), "#nouveautemusicale", "#musiquefrancaise", "#refrain"])]
      .filter(x => x.length > 1).join(" ");
    const prompts = creativePrompts(t);
    return {
      hooks,
      captions: {
        tiktok: hooks[0].text + "\n« " + (t.title || "") + " » — " + (t.artist || "") +
          "\nÉcoute complète : " + link + "\n" + tags + " #tiktokmusique",
        instagram: hooks[1].text + "\n« " + (t.title || "") + " » — " + (t.artist || "") +
          "\nLien d'écoute en bio : " + link + "\n" + tags + " #reelsmusique",
        youtube: hooks[2].text + "\n" + (t.artist || "") + " — « " + (t.title || "") +
          " »\nÉcouter partout : " + link + "\n" + tags + " #shorts"
      },
      prompts,
      link,
      validation: "Pack prêt à valider : rien n'est publié automatiquement. Copie, ouvre l'application cible, puis publie seulement si le rendu te convient."
    };
  }
  const SOCIAL_PLATFORMS = ["TikTok", "Instagram Reels", "YouTube Shorts"];
  const CONTENT_ANGLES = ["Question", "Erreur", "Résultat d'abord", "Nombre précis", "Désaccord", "Histoire"];
  function experimentViews(exp) { return num(exp && (exp.views7 || exp.views1)); }
  function groupAverage(experiments, keyFn) {
    const groups = {};
    for (const exp of experiments || []) {
      const views = experimentViews(exp), key = keyFn(exp);
      if (!key || views <= 0) continue;
      groups[key] = groups[key] || { key, count: 0, views: 0 };
      groups[key].count++; groups[key].views += views;
    }
    return Object.values(groups).map(g => Object.assign({}, g, { average: Math.round(g.views / g.count) }))
      .sort((a, b) => b.average - a.average || b.count - a.count);
  }
  function learningInsights(state) {
    const experiments = (state && state.experiments) || [];
    const measured = experiments.filter(e => experimentViews(e) > 0);
    const byPlatform = groupAverage(measured, e => e.platform);
    const byHook = groupAverage(measured, e => e.hookType);
    const byArtist = groupAverage(measured, e => {
      const t = (state.tracks || []).find(x => x.id === e.trackId); return e.artist || (t && t.artist);
    });
    const byDay = groupAverage(measured, e => e.date ? ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"][new Date(e.date + "T12:00:00Z").getUTCDay()] : "");
    const lessons = [];
    const addLesson = (label, best) => {
      if (!best) return;
      lessons.push("J'ai appris que " + label + " « " + best.key + " » donne en moyenne " +
        best.average + " vues sur " + best.count + " expérience(s)" +
        (best.count < 3 ? " (signal encore faible, à confirmer)." : "."));
    };
    addLesson("la plateforme", byPlatform[0]); addLesson("l'accroche", byHook[0]);
    addLesson("l'artiste", byArtist[0]); addLesson("le jour", byDay[0]);
    return {
      measured: measured.length, byPlatform, byHook, byArtist, byDay, lessons,
      bestPlatform: byPlatform[0] || null, bestHook: byHook[0] || null,
      bestArtist: byArtist[0] || null, bestDay: byDay[0] || null,
      protocol: measured.length >= 6 ? "" :
        "Protocole 80/20 : 80 % des publications reprennent ce qui semble marcher, 20 % testent un nouvel angle. Saisis les vues à J+1 puis J+7 pour au moins 6 expériences avant de conclure."
    };
  }
  function publicationCalendar(state, startDate, days) {
    const ranked = rankedCatalog(state, startDate);
    if (!ranked.length || !startDate) return [];
    const learning = learningInsights(state);
    const pool = ranked.slice(0, Math.min(14, ranked.length));
    const out = []; let previousAngle = "";
    for (let i = 0; i < (days || 7); i++) {
      const date = addDays(startDate, i);
      /* Rotation : le classement tourne, les récents/forts reviennent plus souvent,
         sans imposer le même titre tous les jours. */
      const weightedIndex = Math.floor((i * 0.72) % pool.length);
      const chosen = pool[weightedIndex];
      let platform = SOCIAL_PLATFORMS[i % SOCIAL_PLATFORMS.length];
      if (learning.bestPlatform && learning.bestPlatform.count >= 3 && i % 5 !== 4)
        platform = learning.bestPlatform.key;
      let angle = CONTENT_ANGLES[(i + weightedIndex) % CONTENT_ANGLES.length];
      if (learning.bestHook && learning.bestHook.count >= 3 && i % 5 !== 4) angle = learning.bestHook.key;
      if (angle === previousAngle) angle = CONTENT_ANGLES[(CONTENT_ANGLES.indexOf(angle) + 1) % CONTENT_ANGLES.length];
      previousAngle = angle;
      out.push({
        date, trackId: chosen.track.id, title: chosen.track.title || "Sans titre",
        artist: chosen.track.artist || "", platform, angle,
        score: chosen.visibility.total,
        reason: chosen.visibility.verdict + " · potentiel " + chosen.visibility.total + "/100" +
          (learning.measured >= 6 ? " · ajusté par tes expériences" : " · rotation de test 80/20"),
        key: date + "|" + chosen.track.id + "|" + platform + "|" + angle
      });
    }
    return out;
  }
  function distrokidQueue(state, today) {
    const ranked = rankedCatalog(state, today), queue = [];
    for (const { track } of ranked) {
      if (!String(track.hyperfollow || "").trim()) queue.push({
        key: "hyperfollow|" + track.id, kind: "HyperFollow", trackId: track.id,
        title: "Créer ou récupérer le HyperFollow de « " + (track.title || "") + " »",
        detail: "Ouvre HyperFollow sur DistroKid, copie le lien, puis colle-le dans Connexions.",
        url: "https://distrokid.com/hyperfollow/", cta: "Ouvrir HyperFollow" });
      if (queue.length >= 20) break;
    }
    for (const { track, visibility } of ranked.slice(0, 5)) {
      if (String(track.hyperfollow || "").trim()) queue.push({
        key: "spotlight|" + track.id, kind: "Playlist Spotlight", trackId: track.id,
        title: "Playlist Spotlight pour « " + (track.title || "") + " »",
        detail: "Titre à fort potentiel (" + visibility.total + "/100). Ouvre les outils promo DistroKid et lance Spotlight si l'option est proposée.",
        url: "https://distrokid.com/goodies/", cta: "Ouvrir les outils promo" });
      queue.push({
        key: "wheel|" + track.id, kind: "Wheel of Playlist", trackId: track.id,
        title: "Wheel of Playlist pour « " + (track.title || "") + " »",
        detail: "Rotation promo DistroKid à tenter depuis les outils Goodies, sans placement payé garanti.",
        url: "https://distrokid.com/goodies/", cta: "Ouvrir Wheel of Playlist" });
    }
    for (const { track } of ranked) {
      if (track.releaseDate && track.releaseDate >= today && !pitchDone(state, track)) queue.push({
        key: "pitch|" + track.id, kind: "Pitch Spotify", trackId: track.id,
        title: "Pitcher « " + (track.title || "") + " » avant le " + addDays(track.releaseDate, -7),
        detail: "Sortie le " + track.releaseDate + ". Pitch dans Spotify for Artists au moins 7 jours avant.",
        url: "https://artists.spotify.com/", cta: "Ouvrir Spotify for Artists" });
    }
    const seen = new Set();
    return queue.filter(item => !seen.has(item.key) && seen.add(item.key)).slice(0, 30);
  }
  function visibilityDashboard(state, today) {
    const tracks = state.tracks || [], contents = state.contents || [], experiments = state.experiments || [];
    const contentViews = contents.reduce((s, c) => s + num(c.views), 0);
    const experimentViewsTotal = experiments.reduce((s, e) => s + experimentViews(e), 0);
    const linkTotal = tracks.length * ALL_LINK_FIELDS.length;
    const linkPresent = tracks.reduce((s, t) => s + linkStatus(t).filter(l => l.present).length, 0);
    const calendar = publicationCalendar(state, today, 7);
    const done = state.visibilityDone || {};
    const week = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      const views = contents.filter(c => c.date === date).reduce((s, c) => s + num(c.views), 0) +
        experiments.filter(e => e.date === date).reduce((s, e) => s + experimentViews(e), 0);
      return { date, views };
    });
    return {
      tracks: tracks.length, artists: [...new Set(tracks.map(t => t.artist).filter(Boolean))].length,
      totalViews: contentViews + experimentViewsTotal, contentViews, experimentViews: experimentViewsTotal,
      publishedClips: contents.filter(c => c.status === "Publié" || num(c.views) > 0).length,
      linkRate: linkTotal ? Math.round(linkPresent / linkTotal * 100) : 0,
      linkPresent, linkTotal,
      calendarDone: calendar.filter(item => done[item.key]).length, calendarTotal: calendar.length,
      week, top: rankedCatalog(state, today).slice(0, 10)
    };
  }
  const api = { CALENDAR, LINK_FIELDS, ALL_LINK_FIELDS, num, clamp, addDays, daysBetween, calendarFor, median, extractScore,
    trackScore, parseCSV, toCSV, buildICS, spotifyPitch, distributorBrief, curatorMessage, socialCaptions,
    creativePrompts, healthScore, diagnostics, nextBestAction, recommendations, winningClip, hookLab, plan28,
    priorityTrack, latestStat, testedClips,
    normalizeUrl, detectPlatform, extractLinks, classifyLinks, applyLinks, linkStatus, searchLinks, linkPack,
    normalizeCatalogRecord, catalogIdentity, mergeCatalog, migrateCatalog, visibilityScore, rankedCatalog, catalogQuery,
    contentPack, learningInsights, publicationCalendar, distrokidQueue, visibilityDashboard,
    SOCIAL_PLATFORMS, CONTENT_ANGLES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.KMBCore = api;
})(typeof window !== "undefined" ? window : globalThis);
