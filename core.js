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
    /* Repli titre+artiste : une fiche existante sans ISRC doit recevoir
       l'ISRC/liens du catalogue, pas créer un doublon. */
    const taKey = t => normKey(t && t.title) + "|" + normKey(t && t.artist);
    const byTitleArtist = new Map(tracks.map(t => [taKey(t), t]));
    const seenImport = new Set();
    let added = 0, updated = 0, skipped = 0;
    (records || []).forEach((raw, index) => {
      const rec = normalizeCatalogRecord(raw);
      if (!rec.title) { skipped++; return; }
      const identity = catalogIdentity(rec);
      if (seenImport.has(identity)) { skipped++; return; }
      seenImport.add(identity);
      const found = byIdentity.get(identity) || byTitleArtist.get(taKey(rec));
      if (found) {
        let changed = false;
        for (const [k, v] of Object.entries(rec)) {
          if (!v || found[k] === v) continue;
          /* fillOnly : on complète les champs vides sans écraser les données
             saisies par l'utilisateur ; le rang catalogue, lui, se met à jour. */
          /* Le statut générique du catalogue laisse place au statut réel
             DistroKid (ex. « En cours de traitement ») ; un statut choisi
             par l'utilisateur n'est jamais écrasé. */
          const genericStatus = k === "status" && found[k] === "Sorti (catalogue)";
          if (fillOnly && k !== "catalogRank" && !genericStatus && String(found[k] ?? "").trim() !== "") continue;
          found[k] = v; changed = true;
        }
        byIdentity.set(catalogIdentity(found), found);
        byTitleArtist.set(taKey(found), found);
        if (changed) updated++; else skipped++;
      } else {
        const track = Object.assign({}, rec, {
          id: idFactory ? idFactory(rec, index) : "catalog-" + identity.replace(/[^a-z0-9]+/gi, "-"),
          scoreManual: { hook: "", intention: "", conversion: "", fit: "", exploit: "" }
        });
        tracks.push(track); byIdentity.set(identity, track);
        byTitleArtist.set(taKey(track), track); added++;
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
    /* Méthode pro : 3 à 5 hashtags ciblés, pas une rafale. */
    const tagList = [...new Set([hashtag(t.artist || "Eric James"), hashtag(t.genre || "musique"),
      hashtag(t.mood || "bonne humeur"), "#nouveautemusicale"])]
      .filter(x => x.length > 1).slice(0, 4);
    const tags = tagList.join(" ");
    const prompts = creativePrompts(t);
    const pack = {
      hooks,
      captions: {
        tiktok: hooks[0].text + "\n« " + (t.title || "") + " » — " + (t.artist || "") +
          "\nTu l'écoutes en boucle ou tu passes ? Dis-moi en commentaire 👇" +
          "\nÉcoute complète : " + link + "\n" + tags + " #tiktokmusique",
        instagram: hooks[1].text + "\n« " + (t.title || "") + " » — " + (t.artist || "") +
          "\nÇa te donne envie de danser ou de rêver ? Réponds en commentaire 👇" +
          "\nLien d'écoute en bio : " + link + "\n" + tags + " #reelsmusique",
        youtube: hooks[2].text + "\n" + (t.artist || "") + " — « " + (t.title || "") +
          " »\nTu connais déjà ce refrain ? Dis-le en commentaire 👇" +
          "\nÉcouter partout : " + link + "\n" + tags + " #shorts"
      },
      prompts,
      checklist: null, // rempli ci-dessous une fois le pack construit
      link,
      validation: "Pack prêt à valider : rien n'est publié automatiquement. Copie, ouvre l'application cible, puis publie seulement si le rendu te convient."
    };
    pack.checklist = packChecklist(t, pack, {});
    return pack;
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
      /* Pondération pro (Ditto 2026 + ses propres chiffres TikTok) :
         TikTok prioritaire, Shorts ensuite, Reels en appoint. */
      let platform = PRO_PLATFORM_PATTERN[i % PRO_PLATFORM_PATTERN.length];
      if (learning.bestPlatform && learning.bestPlatform.count >= 3) {
        /* 80/20 appris : la meilleure plateforme domine, 1 jour sur 5 explore
           une autre plateforme pour continuer d'apprendre. */
        platform = i % 5 !== 4 ? learning.bestPlatform.key
          : SOCIAL_PLATFORMS.find(p => p !== learning.bestPlatform.key) || platform;
      }
      let angle = PRO_ANGLES[(i + weightedIndex) % PRO_ANGLES.length];
      if (learning.bestHook && learning.bestHook.count >= 3 && i % 5 !== 4) angle = learning.bestHook.key;
      if (angle === previousAngle) {
        const poolAngles = PRO_ANGLES.includes(angle) ? PRO_ANGLES : CONTENT_ANGLES;
        angle = poolAngles[(poolAngles.indexOf(angle) + 1) % poolAngles.length];
      }
      previousAngle = angle;
      const phase = releasePhase(chosen.track, date);
      out.push({
        date, trackId: chosen.track.id, title: chosen.track.title || "Sans titre",
        artist: chosen.track.artist || "", platform, angle,
        time: proSchedule(platform, date), phase: phase.label, cadence: phase.cadence,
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
    for (const { track } of ranked.slice(0, 5)) {
      queue.push({
        key: "canvas|" + track.id, kind: "Canvas Spotify", trackId: track.id,
        title: "Canvas Spotify pour « " + (track.title || "") + " »",
        detail: "Vidéo verticale en boucle sur Spotify : elle augmente sauvegardes et partages. Générateur gratuit dans les outils DistroKid.",
        url: "https://distrokid.com/goodies/", cta: "Ouvrir les outils promo" });
      queue.push({
        key: "minivideo|" + track.id, kind: "Mini Video", trackId: track.id,
        title: "Mini Video de « " + (track.title || "") + " » pour TikTok/Shorts/Reels",
        detail: "Clip court officiel avec le son nommé artiste + titre : la réutilisation du son est le signal clé TikTok.",
        url: "https://distrokid.com/goodies/", cta: "Ouvrir les outils promo" });
      queue.push({
        key: "promocard|" + track.id, kind: "Carte Promo", trackId: track.id,
        title: "Carte Promo de « " + (track.title || "") + " »",
        detail: "Visuel prêt à partager en story/post avec le lien HyperFollow.",
        url: "https://distrokid.com/goodies/", cta: "Ouvrir les outils promo" });
    }
    for (const { track } of ranked) {
      if (track.releaseDate && track.releaseDate >= today && !pitchDone(state, track)) queue.push({
        key: "pitch|" + track.id, kind: "Pitch Spotify", trackId: track.id,
        title: "Pitcher « " + (track.title || "") + " » avant le " + addDays(track.releaseDate, -7),
        detail: "Sortie le " + track.releaseDate + ". Pitch dans Spotify for Artists au moins 7 jours avant.",
        url: "https://artists.spotify.com/", cta: "Ouvrir Spotify for Artists" });
    }
    const seen = new Set();
    return queue.filter(item => !seen.has(item.key) && seen.add(item.key)).slice(0, 45);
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

  /* ---------- V5 : Méthode des pros ----------
     Réglages fondés sur les statistiques du marché (sources citées dans
     l'app, section « Pourquoi ces réglages ») et sur ses propres chiffres
     DistroKid (TikTok dominant). Aucun chiffre inventé sur ses titres. */
  const PRO_STATS = [
    { stat: "106 000 titres uploadés chaque jour ; 88 % font moins de 1 000 streams",
      lesson: "La différenciation vient du contenu régulier, pas de l'attente ni des playlists.",
      source: "Luminate 2025" },
    { stat: "75 % des utilisateurs TikTok découvrent de la nouvelle musique sur TikTok ; artistes liés à TikTok : +11 % de streams hebdomadaires contre +3 %",
      lesson: "TikTok est la plateforme prioritaire du moteur, devant Shorts et Reels.",
      source: "TikTok / Luminate 2025" },
    { stat: "67 % des artistes indépendants disent que la vidéo sociale est leur première source de nouveaux fans ; TikTok + YouTube = 49 %, playlists Spotify = 17 %, éditorial seul = 1 %",
      lesson: "On investit le temps dans la vidéo courte, pas dans l'attente d'une playlist éditoriale.",
      source: "Ditto Independent Music Report 2026 (5 039 artistes)" },
    { stat: "Pitch éditorial Spotify : au moins 7 jours avant la sortie, idéalement 2 à 3 semaines ; seulement 43 % des artistes savent pitcher",
      lesson: "Chaque sortie future est pitchée tôt : c'est un avantage gratuit que la majorité ne prend pas.",
      source: "Spotify for Artists / Ditto 2026" },
    { stat: "La décision de rester ou de scroller se prend dans les 2 à 3 premières secondes",
      lesson: "Moment musical le plus mémorable dès le début, sous-titres incrustés (vision sans le son), boucle parfaite, son officiel réutilisable.",
      source: "Bonnes pratiques TikTok / Shorts / Reels" },
    { stat: "Cadence des pros : 4-5 posts/semaine en pré-sortie, 7-10 la semaine de sortie, 3-5 en maintien",
      lesson: "La régularité bat le coup d'éclat : le calendrier tient la cadence selon la phase du titre.",
      source: "Méthode de sortie indépendante 2025-2026" },
    { stat: "Chaîne de conversion : vidéo courte → visite du profil → HyperFollow → écoute → sauvegarde / ajout en playlist → réécoute",
      lesson: "On mesure chaque maillon. Sauvegardes, partages et commentaires valent plus que les likes.",
      source: "Méthode de conversion streaming" }
  ];
  const PRO_WEIGHTS = { "TikTok": 50, "YouTube Shorts": 30, "Instagram Reels": 20 };
  const PRO_PLATFORM_PATTERN = ["TikTok", "YouTube Shorts", "TikTok", "Instagram Reels",
    "TikTok", "YouTube Shorts", "TikTok"];
  const PRO_ANGLES = ["Histoire du titre", "Performance", "Moment fort",
    "Personnalité de l'artiste", "Coulisses", "Défi / son à réutiliser"];
  /* Horaires de départ (heure locale) : à tester, puis l'app apprend des
     expériences. L'horaire compte moins que l'accroche et la rétention. */
  function proSchedule(platform, date) {
    const day = date ? new Date(date + "T12:00:00Z").getUTCDay() : 1; // 0 = dimanche
    if (platform === "TikTok")
      return day === 0 ? "9h00 (dimanche matin, créneau TikTok à tester)" : "18h-21h (soirée semaine)";
    if (platform === "Instagram Reels")
      return (day === 3 || day === 4) ? "18h-21h (mercredi/jeudi soir, meilleur créneau Reels)"
        : "18h-21h (soir ; mercredi/jeudi de préférence)";
    if (platform === "YouTube Shorts")
      return day === 5 ? "16h-19h (vendredi, meilleur créneau Shorts)"
        : "16h-19h (fin d'après-midi ; vendredi de préférence)";
    return "18h-21h";
  }
  function releasePhase(track, today) {
    const t = track || {};
    if (t.releaseDate && today) {
      const age = daysBetween(t.releaseDate, today);
      if (age < -7) return { key: "pre", label: "Pré-sortie", cadence: "4-5 posts/semaine",
        detail: "Teaser le moment fort, pré-save HyperFollow, pitch Spotify déjà envoyé (J-21 idéal, J-7 limite)." };
      if (age < 0) return { key: "pre", label: "Pré-sortie (dernière semaine)", cadence: "5-7 posts/semaine",
        detail: "Compte à rebours, extraits quotidiens, pré-save partout." };
      if (age <= 7) return { key: "release", label: "Semaine de sortie", cadence: "7-10 posts/semaine",
        detail: "Maximum de présence : angles variés, réponses aux commentaires dans la première heure." };
      if (age <= 28) return { key: "maintain", label: "Maintien", cadence: "3-5 posts/semaine",
        detail: "Décliner l'angle gagnant, relier au catalogue, suivre les sauvegardes." };
      return { key: "catalog", label: "Catalogue à réactiver", cadence: "3-5 posts/semaine",
        detail: "Nouvel angle sur un ancien titre : histoire, performance, pont avec une nouveauté." };
    }
    if (num(t.catalogRank) > 0 && num(t.catalogRank) <= 10)
      return { key: "recent", label: "Sortie récente du catalogue", cadence: "5-7 posts/semaine",
        detail: "Titre parmi les plus récents DistroKid : le pousser comme une nouveauté." };
    return { key: "catalog", label: "Catalogue à réactiver", cadence: "3-5 posts/semaine",
      detail: "Réactivation par le contenu : un angle pro par publication, régularité d'abord." };
  }
  /* Langue probable du titre (heuristique transparente, pour l'angle et les
     hashtags) : accents/mots français contre mots anglais fréquents. */
  function trackLanguage(track) {
    const title = " " + normKey(track && track.title) + " ";
    const fr = [" je ", " tu ", " le ", " la ", " les ", " de ", " du ", " des ", " mon ", " ma ",
      " pas ", " vie ", " amour ", " coeur ", " danse ", " viens ", " veux ", " suis ", " avec ",
      " pour ", " dans ", " sur ", " qui ", " que ", " est ", " au ", " aux ", " en ", " un ", " une "];
    const en = [" the ", " you ", " i ", " my ", " me ", " love ", " life ", " dance ", " free ",
      " world ", " is ", " it ", " your ", " we ", " on ", " in ", " to ", " a ", " of ", " and "];
    const score = words => words.reduce((s, w) => s + (title.includes(w) ? 1 : 0), 0);
    if (/[àâäéèêëîïôöùûüç]/i.test(String((track && track.title) || ""))) return "fr";
    return score(fr) >= score(en) ? "fr" : "en";
  }
  const COMPLETENESS_FIELDS = [
    ["hyperfollow", "Lien HyperFollow", 20, "Copie-le depuis DistroKid et colle-le dans Connexions : c'est le lien de conversion."],
    ["spotify", "Lien Spotify", 12, "Retrouve le titre via la recherche Spotify de Connexions et colle le lien."],
    ["deezer", "Lien Deezer", 8, "Retrouve le titre via la recherche Deezer de Connexions et colle le lien."],
    ["apple", "Lien Apple Music", 8, "Retrouve le titre via la recherche Apple de Connexions et colle le lien."],
    ["youtube", "Lien YouTube", 8, "DistroKid ne le fournit pas : cherche le titre sur YouTube et colle le lien."],
    ["tiktok", "Lien TikTok / son officiel", 10, "Vérifie que le son officiel est bien rattaché à ton compte TikTok."],
    ["genre", "Genre", 8, "Sert aux hashtags, au pitch et aux playlists ciblées."],
    ["mood", "Ambiance", 6, "Sert aux accroches et aux playlists d'ambiance."],
    ["story", "Histoire du titre", 10, "L'angle « histoire » est un format qui marche : 2 phrases suffisent."],
    ["chorusStart", "Début du moment fort", 6, "Le passage à mettre dès les 3 premières secondes du clip."],
    ["isrc", "ISRC", 4, "Visible sur la page détail DistroKid du titre."]
  ];
  function trackCompleteness(track) {
    const t = track || {};
    const missing = [], present = [];
    let percent = 0;
    for (const [field, label, weight, action] of COMPLETENESS_FIELDS) {
      if (String(t[field] ?? "").trim()) { percent += weight; present.push(label); }
      else missing.push({ field, label, weight, action });
    }
    return { percent, missing, present,
      verdict: percent >= 85 ? "Fiche complète : prête à pousser fort"
        : percent >= 55 ? "Fiche presque complète : complète les manques ci-dessous"
        : "Fiche à compléter avant de pousser" };
  }
  /* Plan de mise en avant automatique d'un titre, méthode pro. */
  function trackProPlan(track, state, today) {
    const t = track || {};
    const phase = releasePhase(t, today);
    const completeness = trackCompleteness(t);
    const language = trackLanguage(t);
    const rank = num(t.catalogRank) || 0;
    const hasStory = !!String(t.story || "").trim();
    const angle = hasStory ? "Histoire du titre"
      : PRO_ANGLES[(rank + (language === "en" ? 2 : 0)) % PRO_ANGLES.length];
    const platforms = Object.entries(PRO_WEIGHTS)
      .sort((a, b) => b[1] - a[1])
      .map(([name, weight]) => ({ name, weight, time: proSchedule(name, today) }));
    const goodies = "https://distrokid.com/goodies/";
    const actions = [
      { kind: "HyperFollow", url: "https://distrokid.com/hyperfollow/",
        state: t.hyperfollow ? "fait" : "à faire",
        label: t.hyperfollow ? "HyperFollow en place : le mettre en bio partout"
          : "Créer/récupérer le HyperFollow et le coller dans Connexions" },
      { kind: "Canvas Spotify", url: goodies, state: "à faire",
        label: "Canvas vertical en boucle pour augmenter sauvegardes et partages Spotify" },
      { kind: "Mini Video", url: goodies, state: "à faire",
        label: "Mini Video officielle : son nommé « " + (t.artist || "") + " — " + (t.title || "") + " », réutilisable par les autres" },
      { kind: "Carte Promo", url: goodies, state: "à faire",
        label: "Carte Promo à partager en story/post avec le lien HyperFollow" },
      { kind: "Playlist Spotlight", url: goodies, state: "à tenter",
        label: "Playlist Spotlight DistroKid (gratuit, sans garantie de placement)" },
      { kind: "Wheel of Playlist", url: goodies, state: "à tenter",
        label: "Wheel of Playlist : rotation promo gratuite" }
    ];
    if (t.releaseDate && today && t.releaseDate > today)
      actions.unshift({ kind: "Pitch Spotify", url: "https://artists.spotify.com/",
        state: pitchDone(state || {}, t) ? "fait" : "urgent",
        label: "Pitcher avant le " + addDays(t.releaseDate, -7) + " (idéalement dès le " +
          addDays(t.releaseDate, -21) + ") : seuls 43 % des artistes le font" });
    return {
      phase, completeness, language, angle, platforms, actions,
      conversion: ["Vidéo courte (accroche 3 s)", "Visite du profil", "HyperFollow",
        "Écoute", "Sauvegarde / ajout en playlist", "Réécoute"],
      identity: "Identité visuelle cohérente pour " + (t.artist || "l'artiste") +
        " : même style de pochette, de sous-titres et de couleurs d'un clip à l'autre."
    };
  }
  /* Checklist qualité « pack parfait » avant publication. Les points
     vérifiables depuis le pack sont cochés automatiquement ; les autres
     sont cochés par Eric-James (état persisté côté application). */
  function packChecklist(track, pack, checked) {
    const t = track || {}, p = pack || {}, done = checked || {};
    const captions = Object.values(p.captions || {});
    const hashtagCounts = captions.map(c => (String(c).match(/#[^\s#]+/g) || []).length);
    const items = [
      { key: "hook3s", label: "Accroche dans les 3 premières secondes",
        detail: "Le moment musical le plus mémorable s'entend dès le début, pas d'intro lente.", auto: false },
      { key: "subtitles", label: "Sous-titres incrustés",
        detail: "Beaucoup regardent sans le son : paroles/accroche lisibles à l'écran.", auto: false },
      { key: "loop", label: "Boucle parfaite",
        detail: "La fin reboucle sur le début sans coupure visible : la réécoute est un signal fort.", auto: false },
      { key: "soundName", label: "Son officiel nommé artiste + titre",
        detail: "« " + (t.artist || "") + " — " + (t.title || "") + " » : la réutilisation du son est le signal clé TikTok.", auto: false },
      { key: "captionQuestion", label: "Légende avec une question",
        detail: "Une question simple pour déclencher les commentaires.",
        auto: captions.length > 0 && captions.every(c => String(c).includes("?")) },
      { key: "hashtags", label: "3 à 5 hashtags ciblés",
        detail: "Artiste, genre, ambiance, nouveauté + plateforme. Pas de rafale générique.",
        auto: hashtagCounts.length > 0 && hashtagCounts.every(n => n >= 3 && n <= 5) },
      { key: "hyperfollow", label: "Lien HyperFollow intégré",
        detail: "Dans la légende et en bio : c'est le maillon vidéo → écoute.",
        auto: !!String(t.hyperfollow || "").trim() },
      { key: "pinnedComment", label: "Commentaire épinglé avec le lien",
        detail: "Épingle ton commentaire avec le lien d'écoute dès la publication.", auto: false },
      { key: "replyFirstHour", label: "Répondre aux commentaires dans la première heure",
        detail: "L'engagement précoce nourrit la diffusion et la conversion.", auto: false }
    ].map(item => Object.assign({}, item, { done: item.auto || !!done[item.key] }));
    const score = Math.round(items.filter(i => i.done).length / items.length * 100);
    return { items, score,
      verdict: score === 100 ? "Pack parfait : prêt à publier après ta validation"
        : score >= 70 ? "Presque parfait : coche les derniers points"
        : "À compléter avant de publier" };
  }
  /* Objectifs chiffrés par palier, depuis ses vrais chiffres uniquement. */
  function proGoals(state, baseline) {
    const tracks = (state && state.tracks) || [];
    const latestByTrack = {};
    for (const s of (state && state.stats) || []) {
      if (!latestByTrack[s.trackId] || String(s.date) > String(latestByTrack[s.trackId].date))
        latestByTrack[s.trackId] = s;
    }
    const streamsByTrack = Object.values(latestByTrack).map(s => num(s.streams));
    const over1000 = streamsByTrack.filter(v => v >= 1000).length;
    const b = baseline || {};
    const tier = (label, current, target, detail) => ({
      label, current, target, detail,
      percent: target ? Math.min(100, Math.round(current / target * 100)) : 0,
      reached: current >= target });
    return [
      tier("Sortir des 88 % : titres à 1 000 streams et plus (relevés saisis)",
        over1000, Math.max(1, Math.min(10, tracks.length)),
        "88 % des titres font moins de 1 000 streams (Luminate 2025). Premier palier : 10 titres au-dessus, mesurés par tes relevés Stats."),
      tier("Relancer la machine : vues catalogue sur 30 jours",
        num(b.days30), 10000,
        "Repère DistroKid du " + (b.date || "dernier relevé") + " : " + num(b.days30) +
        " vues/30 j, en chute après un pic TikTok de " + num(b.peakViews) + " vues en une semaine. Objectif : revenir à 10 000/30 j par la régularité."),
      tier("Retrouver le pic : vues catalogue sur 7 jours",
        num(b.days7), 5000,
        "Repère actuel " + num(b.days7) + " vues/7 j. Le pic prouvé est de " + num(b.peakViews) +
        " vues en une semaine sur TikTok : viser d'abord 5 000/7 j, puis le dépasser."),
      tier("Catalogue branché : liens HyperFollow présents",
        tracks.filter(t => String(t.hyperfollow || "").trim()).length, tracks.length,
        "Sans HyperFollow, la vidéo ne convertit pas en écoutes. Compléter via Connexions, titre par titre, en commençant par le Top à pousser.")
    ];
  }
  /* Ses chiffres face aux statistiques des pros. */
  function proComparison(baseline) {
    const b = baseline || {};
    return [
      { pro: "TikTok est le premier canal de découverte (75 % des utilisateurs y découvrent de la musique ; 49 % des nouveaux fans des indés via TikTok + YouTube)",
        mine: "Confirmé chez toi : TikTok dominant, pic de " + num(b.peakViews) + " vues la " + (b.peakWeek || "meilleure semaine") + ".",
        action: "TikTok prioritaire dans le calendrier (50 % des publications)." },
      { pro: "88 % des titres font moins de 1 000 streams : la régularité du contenu fait la différence",
        mine: num(b.days365) + " vues/365 j mais " + num(b.days7) + " vues/7 j : la machine s'est arrêtée après le pic.",
        action: "Reprendre la cadence pro : 3-5 posts/semaine en maintien, 7-10 en semaine de sortie." },
      { pro: "Playlists Spotify = 17 % des nouveaux fans, éditorial seul = 1 %",
        mine: "Spotify reste modeste dans tes stats DistroKid, Apple quasi nul.",
        action: "Pitcher chaque sortie future (gratuit, 43 % seulement le font), mais investir le temps dans la vidéo." },
      { pro: "Conversion mesurée maillon par maillon : vidéo → profil → HyperFollow → écoute → sauvegarde → réécoute",
        mine: "Baseline globale connue (" + num(b.days30) + " vues/30 j), pas encore de mesure par titre ni par clip.",
        action: "Saisir vues, sauvegardes, partages et commentaires de chaque publication : l'app apprend et ajuste." }
    ];
  }
  /* ---------- V6 : Pilote Autonome (100 % local, zéro token, zéro serveur) ----------
     Moteur déterministe : mêmes données = même plan. Aucun chiffre inventé :
     sans saisie, les réglages de départ V5 restent étiquetés comme tels.
     Publication : la PWA seule ne publie rien (pas de serveur, aucune clé
     stockée). Instagram/Facebook/Threads sont connectés côté Muse ;
     TikTok/YouTube restent en publication manuelle 1 tap tant qu'aucune
     connexion de publication gratuite n'est branchée. */
  const AUTOPILOT_PLATFORMS = [
    { platform: "TikTok", weight: 50, channel: "tiktok", url: "https://www.tiktok.com/" },
    { platform: "YouTube Shorts", weight: 30, channel: "youtube", url: "https://studio.youtube.com/" },
    { platform: "Instagram Reels", weight: 20, channel: "instagram", url: "https://www.instagram.com/" }
  ];
  const PUBLICATION_CHANNELS = [
    { channel: "tiktok", label: "TikTok", platform: "TikTok", autoVia: null,
      note: "Pas de connexion de publication gratuite active ici : API officielle avec autorisation de ton compte requise, à brancher plus tard. En attendant : publication manuelle en 1 tap dans ton application." },
    { channel: "youtube", label: "YouTube Shorts", platform: "YouTube Shorts", autoVia: null,
      note: "Pas de connexion de publication gratuite active ici : API officielle avec autorisation de ton compte requise, à brancher plus tard. En attendant : publication manuelle en 1 tap dans ton application." },
    { channel: "instagram", label: "Instagram Reels", platform: "Instagram Reels", autoVia: "Muse",
      note: "Connecté côté Muse : publication possible via Muse quand tu le demandes (minimum de tokens). La PWA prépare et met en file, elle ne publie pas seule." },
    { channel: "facebook", label: "Facebook", platform: "Facebook", autoVia: "Muse",
      note: "Connecté côté Muse : publication possible via Muse quand tu le demandes (minimum de tokens). La PWA prépare et met en file, elle ne publie pas seule." },
    { channel: "threads", label: "Threads", platform: "Threads", autoVia: "Muse",
      note: "Connecté côté Muse : publication possible via Muse quand tu le demandes (minimum de tokens). La PWA prépare et met en file, elle ne publie pas seule." }
  ];
  const dateSeed = iso => String(iso || "").split("").reduce((s, ch) => s + ch.charCodeAt(0), 0);
  function promotableTracks(state) {
    return activeTracks(state || {}).filter(t => t.status !== "En cours de traitement");
  }
  function autopilotHistory(state) {
    const ap = (state && state.autopilot) || {};
    const fromLog = ((state && state.publicationLog) || [])
      .filter(p => p.status === "publié" || p.status === "fait")
      .map(p => ({ date: p.date, trackId: p.trackId, angle: p.angle || "" }));
    return [...(ap.history || []), ...fromLog];
  }
  function measuredResults(state) {
    const out = [];
    for (const e of (state && state.experiments) || []) {
      const views = experimentViews(e);
      if (views > 0) out.push({ trackId: e.trackId, platform: e.platform || "", angle: e.hookType || "",
        date: e.date || "", time: e.time || "", views, streams: num(e.streams), saves: num(e.saves), source: "expérience" });
    }
    for (const r of (state && state.autopilotResults) || []) {
      if (num(r.views) > 0 || num(r.streams) > 0 || num(r.saves) > 0)
        out.push({ trackId: r.trackId, platform: r.platform || "", angle: r.angle || "",
          date: r.date || "", time: r.time || "", views: num(r.views), streams: num(r.streams),
          saves: num(r.saves), source: "autopilote" });
    }
    for (const c of (state && state.contents) || []) {
      if (num(c.views) > 0) out.push({ trackId: c.trackId, platform: c.platform || "", angle: c.hook || "",
        date: c.date || "", time: c.time || "", views: num(c.views), streams: num(c.clicks),
        saves: num(c.saves), source: "contenu" });
    }
    return out;
  }
  const timeBucket = time => {
    const m = String(time || "").match(/(\d{1,2})\s*h/);
    if (!m) return "";
    const h = Number(m[1]);
    return h < 11 ? "matin (avant 11h)" : h < 15 ? "midi (11h-15h)" : h < 18 ? "après-midi (15h-18h)"
      : h < 22 ? "soirée (18h-22h)" : "nuit (après 22h)";
  };
  function resultGroups(results, keyFn) {
    const groups = {};
    for (const r of results) {
      const key = keyFn(r); if (!key) continue;
      groups[key] = groups[key] || { key, count: 0, views: 0, streams: 0, saves: 0 };
      groups[key].count++; groups[key].views += r.views;
      groups[key].streams += r.streams; groups[key].saves += r.saves;
    }
    return Object.values(groups).map(g => Object.assign({}, g, {
      averageViews: Math.round(g.views / g.count),
      score: Math.round(g.views / g.count + (g.saves / g.count) * 20 + (g.streams / g.count) * 5)
    })).sort((a, b) => b.score - a.score || b.count - a.count);
  }
  /* Apprentissage par les chiffres réels saisis. Sans saisie : aucun gagnant
     inventé, les réglages de départ V5 sont étiquetés « de départ ». */
  function autopilotLearning(state) {
    const results = measuredResults(state || {});
    const byPlatform = resultGroups(results, r => r.platform);
    const byAngle = resultGroups(results, r => r.angle);
    const byTime = resultGroups(results, r => timeBucket(r.time));
    const byTrack = resultGroups(results, r => r.trackId);
    const proof = g => g ? g.count + " publication(s) mesurée(s), " + g.views + " vues au total, " +
      g.averageViews + " vues en moyenne, " + g.saves + " sauvegarde(s), " + g.streams + " écoute(s)/clic(s)" : "";
    const lessons = [];
    if (byPlatform[0]) lessons.push("Plateforme gagnante : " + byPlatform[0].key + " — " + proof(byPlatform[0]) + ".");
    if (byAngle[0]) lessons.push("Accroche/angle gagnant : " + byAngle[0].key + " — " + proof(byAngle[0]) + ".");
    if (byTime[0]) lessons.push("Créneau gagnant : " + byTime[0].key + " — " + proof(byTime[0]) + ".");
    return {
      measured: results.length, byPlatform, byAngle, byTime, byTrack, lessons,
      bestPlatform: byPlatform[0] || null, bestAngle: byAngle[0] || null,
      bestTime: byTime[0] || null, bestTrack: byTrack[0] || null,
      hasData: results.length > 0,
      defaultsLabel: results.length ? "" :
        "Aucun chiffre saisi pour l'instant : réglages de départ V5 (TikTok 50 % / Shorts 30 % / Reels 20 %, horaires conseillés). Saisis les vues/écoutes/saves après publication et l'autopilote recalculera avec la preuve chiffrée."
    };
  }
  /* Titre focus du jour : règles explicables, rotation anti-répétition.
     En cours de traitement = pas encore promouvable. Sans lien HyperFollow,
     un titre n'est choisi que s'il n'existe aucune alternative avec lien. */
  function focusTrack(state, today, options) {
    const o = options || {}, history = o.history || autopilotHistory(state || {});
    const learning = autopilotLearning(state || {});
    const trackAvg = {};
    for (const g of learning.byTrack) trackAvg[g.key] = g;
    let candidates = promotableTracks(state || {});
    const withLink = candidates.filter(t => String(t.hyperfollow || "").trim());
    if (withLink.length) candidates = withLink;
    const scored = candidates.map(track => {
      const vis = visibilityScore(track, state || {}, today);
      const comp = trackCompleteness(track);
      const recent = history.filter(h => h.trackId === track.id && h.date && h.date <= today)
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
      let rotationPenalty = 0, rotationNote = "pas poussé récemment";
      if (recent) {
        const age = daysBetween(recent.date, today);
        rotationPenalty = age <= 1 ? 35 : age <= 3 ? 22 : age <= 7 ? 12 : age <= 14 ? 5 : 0;
        rotationNote = "poussé il y a " + age + " jour(s)" + (rotationPenalty ? " : rotation, on laisse respirer" : "");
      }
      const measured = trackAvg[track.id];
      const statsBonus = measured ? clamp(Math.round(Math.log10(measured.averageViews + 1) * 6), 0, 18) : 0;
      const linkBonus = String(track.hyperfollow || "").trim() ? 15 : 0;
      const score = Math.round(vis.total * 0.6 + comp.percent * 0.25 + linkBonus + statsBonus - rotationPenalty);
      const reasons = [
        "Potentiel de visibilité " + vis.total + "/100 (" + vis.verdict + ")",
        "Fiche complétée à " + comp.percent + " %",
        linkBonus ? "Lien HyperFollow réel présent : la vidéo peut convertir en écoutes"
          : "Attention : pas de lien HyperFollow, pack bloqué tant qu'il n'est pas collé dans Connexions",
        measured ? "Chiffres réels saisis : " + measured.count + " publication(s), " + measured.averageViews + " vues en moyenne"
          : "Aucun chiffre saisi pour ce titre : choix sur liens, complétude et récence, pas sur des vues inventées",
        "Rotation : " + rotationNote
      ];
      return { track, score, reasons, visibility: vis, completeness: comp,
        parts: { visibility: vis.total, completeness: comp.percent, linkBonus, statsBonus, rotationPenalty } };
    }).sort((a, b) => b.score - a.score ||
      (num(a.track.catalogRank) || 9999) - (num(b.track.catalogRank) || 9999) ||
      String(a.track.title || "").localeCompare(String(b.track.title || "")));
    return scored[0] || null;
  }
  /* Angle du jour : rotation déterministe, jamais le même que la veille,
     angle gagnant appris favorisé sauf s'il vient d'être utilisé. */
  function chooseAngle(state, track, date, options) {
    const o = options || {}, history = o.history || autopilotHistory(state || {});
    const previous = [...history].filter(h => h.date && h.date < date && h.angle)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    const learning = autopilotLearning(state || {});
    const seed = dateSeed(date) + (num(track && track.catalogRank) || 0) + num(o.seed);
    let angle = PRO_ANGLES[Math.abs(seed) % PRO_ANGLES.length];
    let reason = "rotation des angles pro (jamais deux fois le même de suite)";
    if (learning.bestAngle && PRO_ANGLES.includes(learning.bestAngle.key) &&
        learning.bestAngle.count >= 2 && (!previous || previous.angle !== learning.bestAngle.key) && !o.seed) {
      angle = learning.bestAngle.key;
      reason = "angle gagnant appris de tes chiffres (" + learning.bestAngle.count +
        " publication(s), " + learning.bestAngle.averageViews + " vues en moyenne)";
    }
    if (previous && angle === previous.angle) {
      angle = PRO_ANGLES[(PRO_ANGLES.indexOf(angle) + 1) % PRO_ANGLES.length];
      reason = "l'angle de la veille (« " + previous.angle + " ») est évité : rotation";
    }
    return { angle, reason, previousAngle: previous ? previous.angle : "" };
  }
  function angleHook(track, angle, seed) {
    const t = track || {}, title = t.title || "ce titre", artist = t.artist || "Eric James";
    const mood = t.mood || "bonne humeur", genre = t.genre || "musique";
    const story = String(t.story || "").trim().replace(/\s+/g, " ").slice(0, 90).replace(/[.!?…]+$/, "");
    const variants = {
      "Histoire du titre": story ? [story + ". C'est de ça que parle « " + title + " ».",
        "Derrière « " + title + " », il y a une vraie histoire. Écoute le refrain."]
        : ["« " + title + " » de " + artist + " : le refrain d'abord, l'histoire juste après.",
           "Ce titre est né d'un moment de vie. Voilà le passage qui le raconte le mieux."],
      "Performance": ["Je chante « " + title + " » en direct, sans filtre. Tu restes jusqu'au refrain ?",
        "Performance brute : « " + title + " », " + artist + ". Le meilleur passage dès le début."],
      "Moment fort": ["Le moment fort de « " + title + " », dès la première seconde. Pas d'intro lente.",
        "3 secondes pour décider : voilà le passage de « " + title + " » qui reste en tête."],
      "Personnalité de l'artiste": ["Moi c'est " + artist + ". Et ça, c'est mon refrain du moment : « " + title + " ».",
        "Derrière " + artist + ", il y a des centaines de titres. Celui-ci, c'est « " + title + " »."],
      "Coulisses": ["Coulisses : comment « " + title + " » a été créé, puis le refrain en entier.",
        "Avant la sortie, après la création : les coulisses de « " + title + " »."],
      "Défi / son à réutiliser": ["Utilise ce son : « " + title + " » de " + artist + ". Montre ta version en commentaire.",
        "Défi du jour : danse ou chante sur « " + title + " » et identifie-moi."]
    };
    const list = variants[angle] || variants["Moment fort"];
    return list[Math.abs(num(seed)) % list.length];
  }
  /* Pack autopilote prêt à publier. Refus explicite sans lien réel :
     promouvoir sans lien d'écoute gaspille la publication. */
  function autopilotPack(track, platform, angle, options) {
    const o = options || {}, t = track || {};
    const link = String(t.hyperfollow || "").trim();
    if (!link) return { ok: false, platform, angle,
      error: "Pack refusé : aucun lien HyperFollow réel pour « " + (t.title || "ce titre") +
        " ». Colle-le d'abord dans Connexions (copié depuis DistroKid), sinon la vidéo ne peut pas convertir en écoutes." };
    const hook = angleHook(t, angle, o.seed);
    const tagList = [...new Set([hashtag(t.artist || "Eric James"), hashtag(t.genre || "musique"),
      hashtag(t.mood || "bonne humeur"), "#nouveautemusicale"])]
      .filter(x => x.length > 1).slice(0, 4);
    const platformTag = platform === "TikTok" ? "#tiktokmusique"
      : platform === "YouTube Shorts" ? "#shorts" : platform === "Instagram Reels" ? "#reelsmusique" : "#musique";
    const tags = [...tagList.slice(0, 4), platformTag].join(" ");
    const keywords = [t.title || "", t.artist || "", t.genre || "", t.mood || "", angle]
      .map(s => String(s).trim()).filter(Boolean);
    const caption = hook + "\n« " + (t.title || "") + " » — " + (t.artist || "") +
      "\nTu l'écoutes en boucle ou tu passes ? Dis-moi en commentaire 👇" +
      "\nÉcoute complète : " + link + "\n" + tags;
    const pack = { ok: true, platform, angle, hook, onScreenText: hook, caption, hashtags: tags,
      keywords, link, time: o.time || proSchedule(platform, o.date),
      weight: (AUTOPILOT_PLATFORMS.find(p => p.platform === platform) || {}).weight || null,
      checklist: null };
    pack.checklist = packChecklist(t, { captions: { main: caption } }, o.checked || {});
    pack.copyText = caption;
    return pack;
  }
  /* File de publication par canal, statuts honnêtes. */
  function publicationQueue(plan, autoPublish) {
    if (!plan || !plan.focus) return [];
    const byPlatform = {};
    for (const p of plan.packs || []) byPlatform[p.platform] = p;
    return PUBLICATION_CHANNELS.map(ch => {
      let pack = byPlatform[ch.platform];
      if (!pack && (ch.channel === "facebook" || ch.channel === "threads")) {
        const base = byPlatform["Instagram Reels"] || (plan.packs || [])[0];
        pack = base && base.ok ? Object.assign({}, base, { platform: ch.platform }) : base;
      }
      const status = !autoPublish ? { key: "paused", label: "Mode auto en pause : publication manuelle en 1 tap" }
        : ch.autoVia ? { key: "ready_auto", label: "Prêt à publier auto via Muse" }
        : { key: "waiting_connection", label: "En attente de connexion auto : publication manuelle en 1 tap" };
      return { channel: ch.channel, label: ch.label, platform: ch.platform, autoVia: ch.autoVia,
        note: ch.note, status: status.key, statusLabel: status.label,
        date: plan.date, trackId: plan.focus.track.id, title: plan.focus.track.title || "",
        artist: plan.focus.track.artist || "", angle: pack && pack.angle ? pack.angle : plan.angle.angle,
        packOk: !!(pack && pack.ok), packError: pack && !pack.ok ? pack.error : "",
        caption: pack && pack.ok ? pack.caption : "", link: pack && pack.ok ? pack.link : "",
        time: pack && pack.ok ? pack.time : "" };
    });
  }
  /* Plan du jour complet + file 7 jours simulée sans répétition immédiate. */
  function autopilotPlan(state, today, options) {
    const o = options || {}, s = state || {};
    const ap = s.autopilot || {};
    const autoPublish = ap.autoPublish !== false;
    const learning = autopilotLearning(s);
    const focus = focusTrack(s, today, o);
    if (!focus) return { date: today, focus: null, packs: [], queue7: [], journal: [],
      learning, autoPublish, publicationQueue: [],
      error: "Aucun titre promouvable : ajoute un titre ou attends la fin du traitement DistroKid." };
    const angleInfo = chooseAngle(s, focus.track, today, { seed: num(ap.angleSeed) });
    /* Source unique de vérité de l'angle, par jour + plateforme + titre focus :
       angle de base du jour, décalé du nombre de régénérations de CETTE
       plateforme. Packs, file 7 jours, file par canal et journal lisent tous
       cette même table — jamais un angle recalculé ailleurs. */
    const angles = {};
    const regenOf = platform =>
      Math.abs(num((ap.angleSeeds || {})[today + "|" + platform + "|" + focus.track.id]));
    for (const p of AUTOPILOT_PLATFORMS) {
      angles[p.platform] = PRO_ANGLES[(PRO_ANGLES.indexOf(angleInfo.angle) + regenOf(p.platform)) % PRO_ANGLES.length];
    }
    const packs = AUTOPILOT_PLATFORMS.map((p, i) => {
      const regen = regenOf(p.platform);
      return autopilotPack(focus.track, p.platform, angles[p.platform],
        { seed: regen + i, date: today, checked: (s.packChecks || {})[focus.track.id] || {} });
    });
    const journal = [
      "Titre focus : « " + (focus.track.title || "") + " » — " + (focus.track.artist || "") +
        " (score autopilote " + focus.score + "). " + focus.reasons.join(" · ") + ".",
      "Angles du jour (même source pour packs, files et journal) : " +
        AUTOPILOT_PLATFORMS.map(p => p.platform + " « " + angles[p.platform] + " »").join(" · ") +
        " — base : " + angleInfo.reason + ". Régénérer un pack décale uniquement l'angle de sa plateforme, partout à la fois.",
      learning.hasData
        ? "Plateformes : pondération de départ TikTok 50 % / Shorts 30 % / Reels 20 %, corrigée par tes chiffres. " +
          learning.lessons.join(" ")
        : "Plateformes : " + learning.defaultsLabel,
      autoPublish
        ? "Publication automatique activée (ton choix) : Instagram, Facebook et Threads prêts à partir via Muse ; TikTok et YouTube en 1 tap tant qu'aucune connexion de publication gratuite n'est branchée. La PWA seule ne publie rien et ne stocke aucune clé."
        : "Publication automatique en pause : tout est préparé, chaque publication part en 1 tap par toi."
    ];
    const queue7 = [];
    const simulated = [...autopilotHistory(s)];
    for (let i = 0; i < 7; i++) {
      const date = addDays(today, i);
      const f = i === 0 ? focus : focusTrack(s, date, { history: simulated });
      if (!f) break;
      const platform = PRO_PLATFORM_PATTERN[i % PRO_PLATFORM_PATTERN.length];
      /* Jour 0 : l'angle de la file est celui du pack de cette plateforme
         (table angles ci-dessus), pas l'angle de base non régénéré. */
      const a = i === 0 ? { angle: angles[platform] || angleInfo.angle, reason: angleInfo.reason }
        : chooseAngle(s, f.track, date, { history: simulated });
      queue7.push({ date, trackId: f.track.id, title: f.track.title || "", artist: f.track.artist || "",
        platform, angle: a.angle, time: proSchedule(platform, date), score: f.score,
        reason: f.reasons[0] + " · angle " + a.angle + " (" + a.reason + ")" });
      simulated.push({ date, trackId: f.track.id, angle: a.angle });
    }
    const plan = { date: today, focus, packs, queue7, journal, angles,
      angle: Object.assign({}, angleInfo, { angle: angles.TikTok, baseAngle: angleInfo.angle }),
      learning, autoPublish };
    plan.publicationQueue = publicationQueue(plan, autoPublish);
    return plan;
  }
  /* ---------- V6 : veille opportunités (sources officielles gratuites) ----------
     Liens vérifiés par recherche web le 2026-12-29. Aucune deadline inventée :
     quand la date dépend de la sortie ou de la source, c'est écrit tel quel.
     Coût > 0 € = opportunité écartée automatiquement. */
  const OPPORTUNITIES = [
    { id: "spotify-pitch", title: "Pitch éditorial Spotify for Artists",
      source: "Spotify for Artists (officiel)", url: "https://artists.spotify.com/",
      sourceUrl: "https://support.spotify.com/td-fr/artists/article/pitching-music-and-videos-to-playlist-editors/",
      cost: 0, relevance: 5, effort: 2, delay: 3,
      deadline: "Au moins 7 jours avant la sortie (règle officielle Spotify) ; la date exacte dépend de ta prochaine sortie",
      action: "Ouvre Spotify for Artists, Musique > À venir, choisis le titre inédit et remplis le pitch (texte prêt dans Titres). Un titre pitché au moins 7 jours avant entre aussi dans le Radar des sorties de tes abonnés. Aucun placement garanti.",
      trackKind: "nextRelease" },
    { id: "distrokid-hyperfollow", title: "HyperFollow : lien unique de conversion",
      source: "DistroKid (officiel)", url: "https://distrokid.com/hyperfollow/",
      sourceUrl: "https://distrokid.com/free-goodies",
      cost: 0, relevance: 5, effort: 1, delay: 5,
      deadline: "À vérifier sur la source (pas de date limite annoncée)",
      action: "Récupère le HyperFollow du titre focus, colle-le dans Connexions et mets-le en bio partout : c'est le maillon vidéo → écoute.",
      trackKind: "focus" },
    { id: "distrokid-spotlight-wheel", title: "Playlist Spotlight + Wheel of Playlist DistroKid",
      source: "DistroKid Goodies (officiel)", url: "https://distrokid.com/goodies/",
      sourceUrl: "https://support.distrokid.com/hc/fr/articles/4712724929427-Goodies-DistroKid-Bien-plus-que-de-la-distribution",
      cost: 0, relevance: 4, effort: 1, delay: 4,
      deadline: "À vérifier sur la source (rotations selon DistroKid, aucune date inventée ici)",
      action: "Dans les outils promo DistroKid, propose le titre focus à Playlist Spotlight (vote) et tourne la Wheel of Playlist. Gratuit pour les membres, aucun placement garanti.",
      trackKind: "focus" },
    { id: "distrokid-mini-canvas", title: "Mini Video, Canvas Spotify et Carte Promo",
      source: "DistroKid Goodies (officiel)", url: "https://distrokid.com/goodies/",
      sourceUrl: "https://distrokid.com/free-goodies",
      cost: 0, relevance: 4, effort: 2, delay: 5,
      deadline: "À vérifier sur la source (pas de date limite annoncée)",
      action: "Génère la Mini Video officielle (son nommé artiste + titre, réutilisable), le Canvas vertical Spotify et une Carte Promo pour le titre focus.",
      trackKind: "focus" },
    { id: "tiktok-artists", title: "TikTok for Artists : compte artiste certifié + stats",
      source: "TikTok / aide DistroKid (officiel)", url: "https://artists.tiktok.com",
      sourceUrl: "https://support.distrokid.com/hc/fr/articles/41940241945875-Obtenir-l-acc%C3%A8s-%C3%A0-TikTok-for-Artists",
      cost: 0, relevance: 5, effort: 3, delay: 2,
      deadline: "À vérifier sur la source (demande de compte artiste, délai de réponse selon TikTok)",
      action: "Demande le compte artiste certifié dans l'application TikTok (Profil > TikTok Studio > Centre des artistes), puis relie TikTok for Artists pour les stats par titre. TikTok est ta plateforme dominante : c'est le canal n°1.",
      trackKind: "focus" },
    { id: "youtube-artists", title: "YouTube pour les artistes : chaîne d'artiste officielle",
      source: "YouTube for Artists (officiel)", url: "https://artists.youtube/intl/fr_ALL/resources/channel-optimization/",
      sourceUrl: "https://artists.youtube/intl/fr_ALL/resources/channel-optimization/",
      cost: 0, relevance: 4, effort: 3, delay: 2,
      deadline: "À vérifier sur la source (éligibilité et demande via le distributeur)",
      action: "Vérifie l'éligibilité à la chaîne d'artiste officielle (titres officiels fournis par DistroKid) et demande-la via DistroKid si ce n'est pas fait ; Shorts réguliers sur le titre focus en attendant.",
      trackKind: "focus" },
    { id: "instagram-audio", title: "Instagram : audio officiel dans les Reels + lien en bio",
      source: "Instagram (officiel)", url: "https://www.instagram.com/",
      sourceUrl: "https://www.instagram.com/",
      cost: 0, relevance: 4, effort: 1, delay: 5,
      deadline: "À vérifier sur la source (pas de date limite annoncée)",
      action: "Publie le Reel du jour avec l'audio officiel du titre (bibliothèque musicale Instagram, livrée par DistroKid) et le HyperFollow en bio, pour que le son soit réutilisable et cliquable.",
      trackKind: "focus" },
    { id: "deezer-apple-artists", title: "Deezer for Creators + Apple Music for Artists",
      source: "Deezer / Apple (officiels)", url: "https://creators.deezer.com/",
      sourceUrl: "https://artists.apple.com/",
      cost: 0, relevance: 3, effort: 2, delay: 3,
      deadline: "À vérifier sur la source (réclamation des profils artistes)",
      action: "Réclame/vérifie tes profils Deezer for Creators et Apple Music for Artists pour suivre les écoutes et garder les pages à jour.",
      trackKind: "focus" }
  ];
  /* Score opportunité /100 : pertinence 50, effort faible 25, délai favorable 25.
     Coût > 0 € : écartée, score 0 (règle 0 € d'Eric-James). */
  function scoreOpportunity(opp) {
    const o = opp || {};
    if (num(o.cost) > 0) return { score: 0, excluded: true,
      reason: "Écartée : coût de " + num(o.cost) + " €, règle 0 € obligatoire." };
    const relevance = clamp(num(o.relevance), 0, 5) / 5 * 50;
    const effort = (5 - clamp(num(o.effort), 0, 5)) / 5 * 25;
    const delay = clamp(num(o.delay), 0, 5) / 5 * 25;
    const score = Math.round(relevance + effort + delay);
    return { score, excluded: false,
      reason: "Pertinence " + num(o.relevance) + "/5 · coût 0 € · effort " + num(o.effort) +
        "/5 · délai " + num(o.delay) + "/5 (5 = effet rapide)." };
  }
  function opportunityPlan(state, today) {
    const s = state || {}, statuses = s.opportunityStatus || {};
    const focus = focusTrack(s, today);
    const nextRelease = promotableTracks(s).concat(activeTracks(s))
      .filter(t => t.releaseDate && t.releaseDate >= today)
      .sort((a, b) => String(a.releaseDate).localeCompare(String(b.releaseDate)))[0] || null;
    return OPPORTUNITIES.map(opp => {
      const scored = scoreOpportunity(opp);
      const track = opp.trackKind === "nextRelease" ? (nextRelease || (focus && focus.track)) : (focus && focus.track);
      const focusLink = focus && focus.track ? String(focus.track.hyperfollow || "").trim() : "";
      const open = opp.id === "distrokid-hyperfollow" && focusLink
        ? { openUrl: focusLink, openLabel: "Ouvrir le HyperFollow du titre focus" }
        : opp.id === "distrokid-hyperfollow"
          ? { openUrl: opp.url, openLabel: "Ouvrir la source officielle DistroKid (générique)" }
          : { openUrl: opp.url, openLabel: "Ouvrir la source" };
      return Object.assign({}, opp, open, {
        score: scored.score, excluded: scored.excluded, scoreReason: scored.reason,
        status: statuses[opp.id] || "à faire",
        suggestedTrackId: track ? track.id : "",
        suggestedTrack: track ? "« " + (track.title || "") + " » — " + (track.artist || "") : "aucun titre promouvable pour l'instant",
        suggestedNote: opp.trackKind === "nextRelease" && !nextRelease
          ? "Aucune sortie future datée dans le catalogue : le pitch se fera sur la prochaine sortie Suno/DistroKid, au moins 7 jours avant."
          : "Titre proposé par l'autopilote selon les mêmes règles que le focus du jour."
      });
    }).sort((a, b) => b.score - a.score);
  }
  /* ---------- V6 : pipeline Suno ----------
     Prompt prêt à copier, régénérable. Les droits selon l'offre Suno sont un
     point de contrôle à vérifier par Eric-James : aucune condition commerciale
     n'est affirmée ici sans sa vérification sur son compte. */
  const SUNO_ALIASES = ["KarManoX", "SEMPER REX", "S E J", "E J S", "KaorMoniX"];
  const SUNO_STATUSES = ["idée", "généré", "à retravailler", "prêt DistroKid", "distribué"];
  function sunoPrompt(idea, seed) {
    const i = idea || {}, s = Math.abs(num(seed));
    const alias = i.alias || "KarManoX", genre = i.genre || "pop française entraînante";
    const mood = i.mood || "joyeuse, lumineuse", theme = i.theme || "profiter de la vie";
    const angle = i.angle || "Moment fort", language = i.language || "français";
    const structures = [
      "[Intro courte] [Couplet 1] [Pré-refrain] [Refrain] [Couplet 2] [Refrain] [Pont] [Refrain final]",
      "[Refrain d'abord] [Couplet 1] [Refrain] [Couplet 2] [Pont] [Refrain final]",
      "[Intro chantée] [Couplet 1] [Refrain] [Couplet 2] [Refrain] [Outro en boucle]",
      "[Couplet parlé-chanté] [Refrain] [Couplet 2] [Refrain] [Break dansant] [Refrain final en chœur]"
    ];
    const hooks = [
      "Refrain simple et mémorable dès les premières secondes, phrase-titre répétée, facile à chanter en boucle.",
      "Refrain accrocheur pensé pour un extrait de 7 à 15 secondes : le moment fort arrive tout de suite.",
      "Refrain lumineux avec une phrase que tout le monde peut reprendre, boucle propre en fin de titre.",
      "Refrain en question-réponse, fait pour les commentaires et les duos sur les réseaux."
    ];
    /* Variation visible à chaque régénération : énergie, voix et arrangement
       tournent à chaque graine, pas seulement la structure. */
    const energies = ["énergie solaire qui monte", "groove dansant immédiat",
      "douceur lumineuse puis explosion au refrain", "pulsation festive de soirée",
      "intimité chaleureuse, refrain en chœur", "élan joyeux façon hymne d'été"];
    const voices = ["voix claire et naturelle", "voix souriante et proche",
      "voix puissante sur le refrain", "voix douce, chœurs d'amis au refrain",
      "voix rythmée, presque parlée sur les couplets", "voix cristalline, harmonies légères"];
    const arrangements = ["production propre et moderne", "guitares acoustiques et claps",
      "synthés lumineux et basse ronde", "piano, cordes légères et beat pop",
      "percussions organiques et cuivres discrets", "ukulele, shaker et claps de foule"];
    const style = genre + ", ambiance " + mood + ", " + voices[s % voices.length] + " en " + language + ", " +
      arrangements[s % arrangements.length] + ", " + energies[s % energies.length] + ", " +
      hooks[s % hooks.length];
    const structure = structures[s % structures.length];
    const openings = [
      "Ouvre sur une image concrète de la vie quotidienne, phrases courtes.",
      "Ouvre directement sur la phrase-titre, comme un slogan qu'on retient.",
      "Ouvre par une question à l'auditeur, réponse dans le refrain.",
      "Ouvre sur un petit moment de bonheur, très visuel, parfait en clip."
    ];
    const lyrics = [
      "[Couplet 1]", "Parle de : " + theme + ". " + openings[s % openings.length],
      "[Pré-refrain]", "La tension monte vers la phrase-titre.",
      "[Refrain]", "Phrase-titre répétée, facile à retenir : c'est le passage des clips TikTok/Shorts/Reels.",
      "[Couplet 2]", "Nouvelle image sur le même thème, angle : " + angle + ".",
      "[Pont]", "Respiration, puis retour du refrain plus fort.",
      "[Refrain final]", "Même refrain, énergie maximale (" + energies[s % energies.length] + "), fin en boucle propre."
    ].join("\n");
    const full = "Variante n° " + (s + 1) + " (régénère pour une autre énergie/structure)\n" +
      "Titre de travail : " + (i.title || "à nommer") + " — artiste : " + alias +
      "\nStyle Suno : " + style + "\nStructure : " + structure +
      "\nParoles (trame à compléter/régénérer) :\n" + lyrics +
      "\nAngle de promotion prévu : " + angle + " (clip court dès la sortie, lien HyperFollow en bio).";
    return { style, structure, lyrics, full, alias, seed: s };
  }
  function sunoChecklist(idea, checked) {
    const done = checked || {}, i = idea || {};
    const items = [
      { key: "droits", label: "Droits vérifiés selon ton offre Suno",
        detail: "Point de contrôle : vérifie sur ton compte Suno que ton offre autorise l'exploitation commerciale/distribution de ce titre avant DistroKid. L'app n'affirme aucune condition à ta place." },
      { key: "audio", label: "Qualité audio écoutée en entier",
        detail: "Aucun défaut audible, début propre, refrain fort dès les premières secondes, fin nette." },
      { key: "pochette", label: "Pochette prête",
        detail: "Image carrée propre, lisible en miniature, cohérente avec l'identité de " + (i.alias || "l'artiste") + "." },
      { key: "alias", label: "Titre et artiste cohérents",
        detail: "Alias choisi parmi " + SUNO_ALIASES.join(", ") + " et orthographe identique partout (Suno, DistroKid, réseaux)." },
      { key: "paroles", label: "Paroles relues",
        detail: "Aucune phrase involontaire, phrase-titre claire pour les clips et les sous-titres." },
      { key: "pitch", label: "Sortie datée pour le pitch Spotify",
        detail: "Prévoir la livraison DistroKid assez tôt pour pitcher au moins 7 jours avant la sortie." }
    ].map(item => Object.assign({}, item, { done: !!done[item.key] }));
    const score = Math.round(items.filter(x => x.done).length / items.length * 100);
    return { items, score, ready: score === 100,
      verdict: score === 100 ? "Prêt pour DistroKid après ta validation"
        : "Checklist à " + score + " % : termine les points ci-dessus avant distribution" };
  }
  /* ---------- V6 : économie musique (registre local, aucun chiffre inventé) ---------- */
  function economySummary(entries) {
    const list = entries || [];
    let revenue = 0, cost = 0;
    const byTrack = {}, byPlatform = {}, byMonth = {};
    const bucket = (obj, key) => obj[key] = obj[key] || { key, revenue: 0, cost: 0, balance: 0, count: 0 };
    for (const e of list) {
      const amount = Math.abs(num(e.amount));
      const isCost = e.type === "coût" || e.type === "cout";
      if (isCost) cost += amount; else revenue += amount;
      const month = String(e.date || "").slice(0, 7) || "sans date";
      for (const [obj, key] of [[byTrack, e.trackTitle || e.trackId || "Sans titre"],
          [byPlatform, e.platform || "Autre"], [byMonth, month]]) {
        const b = bucket(obj, key);
        if (isCost) b.cost += amount; else b.revenue += amount;
        b.balance = Math.round((b.revenue - b.cost) * 100) / 100; b.count++;
      }
    }
    const sortRows = obj => Object.values(obj)
      .map(r => ({ key: r.key, revenue: Math.round(r.revenue * 100) / 100,
        cost: Math.round(r.cost * 100) / 100, balance: r.balance, count: r.count }))
      .sort((a, b) => b.balance - a.balance);
    return { count: list.length,
      revenue: Math.round(revenue * 100) / 100, cost: Math.round(cost * 100) / 100,
      balance: Math.round((revenue - cost) * 100) / 100,
      byTrack: sortRows(byTrack), byPlatform: sortRows(byPlatform),
      byMonth: sortRows(byMonth).sort((a, b) => String(a.key).localeCompare(String(b.key))),
      empty: list.length === 0 };
  }
  /* Import CSV économie : date,titre,plateforme,type,montant,label
     (variantes anglaises acceptées). Lignes illisibles comptées, jamais inventées. */
  function parseEconomyCSV(text, tracks) {
    const { records } = parseCSV(text);
    const entries = []; let skipped = 0;
    const byTitle = {};
    for (const t of tracks || []) byTitle[normKey(t.title)] = t;
    for (const r of records) {
      const get = names => { for (const n of names) if (r[n] != null && String(r[n]).trim() !== "") return String(r[n]).trim(); return ""; };
      const amountRaw = get(["montant", "amount", "revenu", "revenue"]);
      const amount = num(amountRaw);
      const title = get(["titre", "trackTitle", "title", "track"]);
      if (!amountRaw || !Number.isFinite(amount)) { skipped++; continue; }
      const typeRaw = normKey(get(["type", "kind"]));
      const type = typeRaw.includes("cout") || typeRaw.includes("cost") || amount < 0 ? "coût" : "revenu";
      const track = byTitle[normKey(title)];
      entries.push({ date: get(["date", "jour"]).slice(0, 10), trackId: track ? track.id : "",
        trackTitle: track ? track.title : title, platform: get(["plateforme", "platform", "source"]) || "Autre",
        type, amount: Math.abs(amount), label: get(["label", "libelle", "note", "description"]) });
    }
    return { entries, skipped };
  }
  const api = { CALENDAR, LINK_FIELDS, ALL_LINK_FIELDS, num, clamp, addDays, daysBetween, calendarFor, median, extractScore,
    trackScore, parseCSV, toCSV, buildICS, spotifyPitch, distributorBrief, curatorMessage, socialCaptions,
    creativePrompts, healthScore, diagnostics, nextBestAction, recommendations, winningClip, hookLab, plan28,
    priorityTrack, latestStat, testedClips,
    normalizeUrl, detectPlatform, extractLinks, classifyLinks, applyLinks, linkStatus, searchLinks, linkPack,
    normalizeCatalogRecord, catalogIdentity, mergeCatalog, migrateCatalog, visibilityScore, rankedCatalog, catalogQuery,
    contentPack, learningInsights, publicationCalendar, distrokidQueue, visibilityDashboard,
    SOCIAL_PLATFORMS, CONTENT_ANGLES,
    PRO_STATS, PRO_WEIGHTS, PRO_PLATFORM_PATTERN, PRO_ANGLES, proSchedule, releasePhase,
    trackLanguage, trackCompleteness, trackProPlan, packChecklist, proGoals, proComparison,
    AUTOPILOT_PLATFORMS, PUBLICATION_CHANNELS, promotableTracks, autopilotHistory, measuredResults,
    timeBucket, autopilotLearning, focusTrack, chooseAngle, angleHook, autopilotPack,
    publicationQueue, autopilotPlan, OPPORTUNITIES, scoreOpportunity, opportunityPlan,
    SUNO_ALIASES, SUNO_STATUSES, sunoPrompt, sunoChecklist, economySummary, parseEconomyCSV };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.KMBCore = api;
})(typeof window !== "undefined" ? window : globalThis);
