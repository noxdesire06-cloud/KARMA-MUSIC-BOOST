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
  const api = { CALENDAR, num, clamp, addDays, calendarFor, median, extractScore, trackScore, parseCSV, toCSV, buildICS, spotifyPitch, distributorBrief, curatorMessage, socialCaptions, creativePrompts };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.KMBCore = api;
})(typeof window !== "undefined" ? window : globalThis);
