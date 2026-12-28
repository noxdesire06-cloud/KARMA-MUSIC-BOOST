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
      if (!t.releaseDate && t.status !== "Sorti (catalogue)") out.push({ severity: "moyenne", screen: "tracks",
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
  const api = { CALENDAR, LINK_FIELDS, ALL_LINK_FIELDS, num, clamp, addDays, daysBetween, calendarFor, median, extractScore,
    trackScore, parseCSV, toCSV, buildICS, spotifyPitch, distributorBrief, curatorMessage, socialCaptions,
    creativePrompts, healthScore, diagnostics, nextBestAction, recommendations, winningClip, hookLab, plan28,
    priorityTrack, latestStat, testedClips,
    normalizeUrl, detectPlatform, extractLinks, classifyLinks, applyLinks, linkStatus, searchLinks, linkPack };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.KMBCore = api;
})(typeof window !== "undefined" ? window : globalThis);
