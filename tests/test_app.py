"""Tests KARMA Music Boost : fichiers PWA, logique core.js, absence de secrets."""
import json
import os
import re
import struct
import subprocess
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as fh:
        return fh.read()


class TestFiles(unittest.TestCase):
    def test_required_files_exist(self):
        for rel in ["index.html", "styles.css", "app.js", "core.js", "config.js", "catalogue.js",
                    "manifest.webmanifest", "sw.js", "icon.svg",
                    "icons/icon-192.png", "icons/icon-512.png",
                    "supabase/schema.sql", ".github/workflows/deploy.yml",
                    "README.md", "DEPLOIEMENT.md", "tools/autopilot_digest.py"]:
            self.assertTrue(os.path.isfile(os.path.join(ROOT, rel)), rel)

    def test_manifest_valid_and_installable(self):
        m = json.loads(read("manifest.webmanifest"))
        self.assertEqual(m["display"], "standalone")
        self.assertEqual(m["lang"], "fr")
        sizes = {i["sizes"] for i in m["icons"]}
        self.assertIn("192x192", sizes)
        self.assertIn("512x512", sizes)

    def test_icons_are_real_pngs_with_right_size(self):
        for name, size in [("icon-192.png", 192), ("icon-512.png", 512)]:
            with open(os.path.join(ROOT, "icons", name), "rb") as fh:
                data = fh.read()
            self.assertTrue(data.startswith(b"\x89PNG"), name)
            w, h = struct.unpack(">II", data[16:24])
            self.assertEqual((w, h), (size, size), name)

    def test_service_worker_caches_shell(self):
        sw = read("sw.js")
        for asset in ["index.html", "styles.css", "app.js", "core.js", "config.js", "catalogue.js"]:
            self.assertIn(asset, sw)
        self.assertIn("addEventListener(\"fetch\"", sw)

    def test_relative_paths_only(self):
        html = read("index.html")
        self.assertNotRegex(html, r'(?:src|href)="/')
        self.assertIn('name="viewport"', html)

    def test_six_screens_and_backup(self):
        html = read("index.html")
        for screen in ["today", "tracks", "content", "playlists", "stats", "pilotage", "visibility", "connections", "backup", "autopilot"]:
            self.assertIn(f'id="screen-{screen}"', html)
        self.assertEqual(html.count("data-screen="), 6)

    def test_v5_marker_and_cache_bump(self):
        self.assertIn("V6.1", read("index.html"))
        self.assertIn("version-badge", read("index.html"))
        self.assertIn("Pilotage", read("index.html"))
        self.assertIn("Connexions", read("index.html"))
        self.assertIn('CACHE = "karma-music-boost-v6-1-autopilote"', read("sw.js"))
        app = read("app.js")
        for token in ["renderPilotage", "healthScore", "nextBestAction", "recommendations",
                      "hookLab", "plan28", "regen-hooks", "copy-hook", "start-plan",
                      "renderConnections", "paste-links", "copy-pack", "share-pack",
                      "artistAccounts", "data-account-key", "linkStatus", "searchLinks",
                      "renderVisibility", "visibilityScore", "rankedCatalog", "catalogQuery",
                      "contentPack", "publicationCalendar", "learningInsights", "distrokidQueue",
                      "visibilityDashboard", "mergeCatalog", "experiments", "visibilityDone",
                      "data-visibility-key", "regen-pack", "copy-pack-part", "more-tracks",
                      "PRO_STATS", "PRO_WEIGHTS", "trackProPlan", "packChecklist", "proGoals",
                      "proComparison", "packChecks", "data-pack-check",
                      "Statistiques des pros", "Checklist pack parfait", "Objectifs par palier",
                      "Fiche complétée à"]:
            self.assertIn(token, app)

    def test_official_platform_links(self):
        app = read("app.js")
        for url in ["https://distrokid.com/", "https://distrokid.com/mymusic/",
                    "https://distrokid.com/hyperfollow/", "https://distrokid.com/new/",
                    "https://distrokid.com/goodies/", "https://artists.spotify.com/",
                    "https://creators.deezer.com/", "https://artists.apple.com/",
                    "https://studio.youtube.com/", "https://www.tiktok.com/",
                    "https://www.instagram.com/", "https://chatgpt.com/",
                    "https://www.loremotion.com/"]:
            self.assertIn(url, app)

    def test_seed_tracks_without_invented_data(self):
        app = read("app.js")
        self.assertIn("catalogTracks()", app)
        self.assertIn("tracks: catalogTracks()", app)
        self.assertNotIn("S1 PÆRX", app)
        self.assertIn("Catalogue DistroKid chargé : 239 titres, liens des 50 récentes complétés ✓", app)
        self.assertIn("CATALOG.baseline", app)
        html = read("index.html")
        self.assertLess(html.index("catalogue.js"), html.index("app.js"))

    def test_no_secrets_and_publishable_config(self):
        config = read("config.js")
        self.assertIn('supabaseUrl: "https://gipobfvsjxhenduyixxx.supabase.co"', config)
        self.assertRegex(config, r'supabasePublishableKey: "sb_publishable_[A-Za-z0-9_-]+"')
        for rel in ["app.js", "core.js", "config.js", "index.html"]:
            content = read(rel)
            self.assertNotRegex(content, r"sb_secret_|service_role\s*[:=]\s*[\"']|eyJ[A-Za-z0-9_-]{20,}", rel)

    def test_schema_has_rls_and_grants(self):
        sql = read("supabase", "schema.sql")
        self.assertIn("enable row level security", sql)
        self.assertIn("auth.uid() = owner_id", sql)
        self.assertIn("grant select, insert, update, delete", sql)
        self.assertIn("revoke all", sql)

    def test_workflow_tests_then_deploys(self):
        wf = read(".github", "workflows", "deploy.yml")
        self.assertIn("unittest", wf)
        self.assertIn("deploy-pages", wf)
        self.assertIn("needs: test", wf)

    def test_mobile_css_no_overflow(self):
        css = read("styles.css")
        self.assertIn("overflow-x:hidden", css)
        self.assertIn("bottom-nav", css)
        self.assertIn("min-height:52px", css)  # gros boutons tactiles
        self.assertIn(":focus-visible", css)   # accessibilité clavier

    def test_js_syntax(self):
        for rel in ["app.js", "core.js", "config.js", "sw.js", "catalogue.js"]:
            out = subprocess.run(["node", "--check", os.path.join(ROOT, rel)],
                                 capture_output=True, text=True)
            self.assertEqual(out.returncode, 0, rel + ": " + out.stderr)


class TestCoreLogic(unittest.TestCase):
    def run_node(self, script):
        out = subprocess.run(["node", "-e", script], capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(out.returncode, 0, out.stderr)
        return json.loads(out.stdout.strip().splitlines()[-1])

    def test_calendar_offsets_and_dates(self):
        r = self.run_node("""
          const C = require('./core.js');
          const cal = C.calendarFor({id:'t1', title:'X', releaseDate:'2027-01-29'});
          console.log(JSON.stringify({n: cal.length, offsets: cal.map(c=>c.offset),
            first: cal[0].date, pitchDay: cal[3].date, last: cal[cal.length-1].date}));
        """)
        self.assertEqual(r["offsets"], [-28, -21, -14, -7, -1, 0, 1, 3, 7, 14, 28])
        self.assertEqual(r["first"], "2027-01-01")
        self.assertEqual(r["pitchDay"], "2027-01-22")
        self.assertEqual(r["last"], "2027-02-26")

    def test_score_bounds_and_winner(self):
        r = self.run_node("""
          const C = require('./core.js');
          const track = {id:'t1', title:'X', artist:'Eric James', genre:'Pop', mood:'joyeuse',
            story:'histoire', comparables:'A, B', chorusStart:'0:42', hyperfollow:'https://x',
            spotify:'https://s', youtube:'https://y', scoreManual:{}};
          const contents = [
            {id:'c1', trackId:'t1', views:10000, shares:300, saves:250, comments:80, clicks:400, followers:60, retention:70},
            {id:'c2', trackId:'t1', views:10000, shares:10, saves:5, comments:2, clicks:10, followers:1, retention:25}];
          const stats = [{trackId:'t1', date:'2027-01-01', streams:5000, listeners:2000, saves:300, playlistAdds:120, completion:65}];
          const s = C.trackScore(track, contents, stats);
          const empty = C.trackScore({id:'t2', scoreManual:{}}, [], []);
          console.log(JSON.stringify({total:s.total, parts:s.parts,
            winner: C.extractScore(contents[0]) > C.extractScore(contents[1]),
            emptyTotal: empty.total, median: C.median([1,3,2,10])}));
        """)
        self.assertTrue(0 <= r["total"] <= 100)
        self.assertGreater(r["total"], 50)
        self.assertTrue(r["winner"])
        self.assertEqual(r["emptyTotal"], 0)
        self.assertEqual(r["median"], 2.5)

    def test_csv_roundtrip_and_ics(self):
        r = self.run_node("""
          const C = require('./core.js');
          const csv = C.toCSV(['title','artist'], [{title:'A, B', artist:'Eric "James"'}]);
          const parsed = C.parseCSV(csv);
          const semi = C.parseCSV('title;artist\\nX;Y\\n');
          const ics = C.buildICS([{key:'k1', date:'2027-01-29', label:'Sortie', trackTitle:'X, Y', detail:'détail'}]);
          console.log(JSON.stringify({title: parsed.records[0].title, artist: parsed.records[0].artist,
            semi: semi.records[0].artist, icsOk: ics.includes('DTSTART;VALUE=DATE:20270129') && ics.includes('X\\\\, Y')}));
        """)
        self.assertEqual(r["title"], "A, B")
        self.assertEqual(r["artist"], 'Eric "James"')
        self.assertEqual(r["semi"], "Y")
        self.assertTrue(r["icsOk"])

    def test_pitch_max_500_and_texts(self):
        r = self.run_node("""
          const C = require('./core.js');
          const track = {title:'ENJOY YOUR LIFE', artist:'Eric James', genre:'Funk',
            mood:'joyeuse', story:'x'.repeat(900), comparables:'A', releaseDate:'2027-02-05',
            hyperfollow:'https://hyperfollow.example/x'};
          const pitch = C.spotifyPitch(track);
          console.log(JSON.stringify({len: pitch.length,
            brief: C.distributorBrief(track).includes('BRIEF'),
            curator: C.curatorMessage(track, {name:'Léa', playlist:'Soleil'}).includes('Léa'),
            caps: Object.keys(C.socialCaptions(track)).length,
            prompts: C.creativePrompts(track).loremotion.includes('9:16')}));
        """)
        self.assertLessEqual(r["len"], 500)
        self.assertTrue(r["brief"] and r["curator"] and r["prompts"])
        self.assertEqual(r["caps"], 3)

    def test_v2_health_diagnostics_next_action(self):
        r = self.run_node("""
          const C = require('./core.js');
          const empty = {tracks:[{id:'t1', title:'ENJOY YOUR LIFE', artist:'Eric James', status:'À préparer', scoreManual:{}}],
            contents:[], stats:[], curators:[], tasksDone:{}};
          const h0 = C.healthScore(empty, '2026-12-28');
          const d0 = C.diagnostics(empty, '2026-12-28');
          const nba0 = C.nextBestAction(empty, '2026-12-28');
          const full = {tracks:[{id:'t1', title:'X', artist:'Eric James', status:'Sorti (catalogue)',
              genre:'Funk', mood:'joyeuse', story:'histoire', comparables:'A', chorusStart:'0:42',
              hyperfollow:'https://h', spotify:'https://s', deezer:'https://d', apple:'https://a', youtube:'https://y', scoreManual:{}}],
            contents:[1,2,3].map(i=>({id:'c'+i, trackId:'t1', title:'Clip '+i, hook:'Refrain immédiat',
              platform:'TikTok', views:5000*i, shares:100*i, saves:80*i, comments:20*i, clicks:150*i, followers:30*i, retention:60})),
            stats:[{trackId:'t1', date:'2026-12-27', streams:9000, listeners:3000, saves:450, playlistAdds:200, completion:70}],
            curators:[1,2,3,4,5].map(i=>({id:'u'+i, kind:'curateur', name:'C'+i, status:'Envoyé'})),
            tasksDone:{}};
          const h1 = C.healthScore(full, '2026-12-28');
          const late = {tracks:[{id:'t2', title:'Y', status:'À préparer', releaseDate:'2027-01-02', scoreManual:{}}],
            contents:[], stats:[], curators:[], tasksDone:{}};
          const dLate = C.diagnostics(late, '2026-12-28');
          console.log(JSON.stringify({h0:h0.total, parts:h0.parts.length, maxSum:h0.parts.reduce((s,p)=>s+p.max,0),
            diagTitles:d0.map(d=>d.title), nba:nba0.title, h1:h1.total,
            latePitch:dLate.some(d=>d.title.includes('Pitch'))}));
        """)
        self.assertEqual(r["parts"], 5)
        self.assertEqual(r["maxSum"], 100)
        self.assertLess(r["h0"], 30)
        self.assertGreaterEqual(r["h1"], 90)
        self.assertTrue(any("Liens absents" in t for t in r["diagTitles"]))
        self.assertTrue(any("Aucun clip testé" in t for t in r["diagTitles"]))
        self.assertTrue(r["nba"])
        self.assertTrue(r["latePitch"])

    def test_v2_recommendations_and_missing_data(self):
        r = self.run_node("""
          const C = require('./core.js');
          const bare = {tracks:[{id:'t1', title:'X', status:'À préparer', scoreManual:{}}],
            contents:[], stats:[], curators:[], tasksDone:{}};
          const r0 = C.recommendations(bare, '2026-12-28');
          const rich = {tracks:[
              {id:'t1', title:'Fort', status:'Sorti (catalogue)', genre:'Funk', mood:'joyeuse', story:'h',
               comparables:'A', chorusStart:'0:42', hyperfollow:'https://h', spotify:'https://s', youtube:'https://y', scoreManual:{}},
              {id:'t2', title:'Faible', status:'Sorti (catalogue)', scoreManual:{}}],
            contents:[
              {id:'c1', trackId:'t1', title:'Gagnant', hook:'Refrain immédiat', platform:'TikTok', views:10000, shares:400, saves:300, comments:100, clicks:600, followers:90, retention:75},
              {id:'c2', trackId:'t1', title:'Plat', hook:'Performance', platform:'TikTok', views:8000, shares:5, saves:2, comments:1, clicks:3, followers:0, retention:15},
              {id:'c3', trackId:'t2', title:'Faible clip', hook:'Performance', platform:'TikTok', views:2000, shares:2, saves:1, comments:0, clicks:1, followers:0, retention:10}],
            stats:[{trackId:'t1', date:'2026-12-27', streams:9000, listeners:3000, saves:450, playlistAdds:200, completion:70},
                   {trackId:'t2', date:'2026-12-27', streams:100, listeners:90, saves:1, playlistAdds:0, completion:20}],
            curators:[], tasksDone:{}};
          const r1 = C.recommendations(rich, '2026-12-28');
          console.log(JSON.stringify({missing:r0.missingData.length, enough0:r0.enoughData, winner0:r0.winner,
            push:r1.push.title, winner:r1.winner.title, redo:r1.redo.length, stop:r1.stop, enough1:r1.enoughData}));
        """)
        self.assertGreaterEqual(r["missing"], 2)
        self.assertFalse(r["enough0"])
        self.assertIsNone(r["winner0"])
        self.assertEqual(r["push"], "Fort")
        self.assertEqual(r["winner"], "Gagnant")
        self.assertGreaterEqual(r["redo"], 1)
        self.assertTrue(any("Arrêter" in s or "réserve" in s for s in r["stop"]))
        self.assertTrue(r["enough1"])

    def test_v2_hook_lab_regenerates(self):
        r = self.run_node("""
          const C = require('./core.js');
          const track = {title:'ENJOY YOUR LIFE', artist:'Eric James', genre:'Funk / rap',
            mood:'joyeuse', story:'Un bourdon maladroit qui apprend à profiter de la vie'};
          const a = C.hookLab(track, 0), b = C.hookLab(track, 1), c = C.hookLab(track, 0);
          console.log(JSON.stringify({n:a.length, types:a.map(h=>h.type),
            mentionsTitle:a.some(h=>h.text.includes('ENJOY YOUR LIFE')),
            mentionsStory:a.some(h=>h.text.includes('bourdon')),
            regenerated: JSON.stringify(a) !== JSON.stringify(b),
            deterministic: JSON.stringify(a) === JSON.stringify(c),
            allText: a.every(h=>h.text.length > 15)}));
        """)
        self.assertEqual(r["n"], 6)
        for t in ["Question", "Erreur", "Résultat d'abord", "Nombre précis", "Désaccord"]:
            self.assertIn(t, r["types"])
        self.assertTrue(r["mentionsTitle"] and r["mentionsStory"])
        self.assertTrue(r["regenerated"] and r["deterministic"] and r["allText"])

    def test_v2_plan28_dated_from_real_state(self):
        r = self.run_node("""
          const C = require('./core.js');
          const track = {id:'t1', title:'X', status:'À préparer', scoreManual:{}};
          const state = {tracks:[track], contents:[], stats:[], curators:[], tasksDone:{}};
          const plan = C.plan28(state, track, '2026-12-28');
          const withLinks = Object.assign({}, track, {hyperfollow:'https://h', spotify:'https://s',
            deezer:'https://d', apple:'https://a', youtube:'https://y'});
          const plan2 = C.plan28(state, withLinks, '2026-12-28');
          console.log(JSON.stringify({n:plan.length, offsets:plan.map(s=>s.offset),
            first:plan[0].date, last:plan[plan.length-1].date,
            firstLabel:plan[0].label, firstLabel2:plan2[0].label,
            keysUnique:new Set(plan.map(s=>s.key)).size === plan.length,
            empty:C.plan28(state, null, '2026-12-28').length}));
        """)
        self.assertEqual(r["offsets"][0], 0)
        self.assertEqual(r["offsets"][-1], 28)
        self.assertEqual(r["first"], "2026-12-28")
        self.assertEqual(r["last"], "2027-01-25")
        self.assertIn("Compléter les liens", r["firstLabel"])
        self.assertIn("Vérifier les liens", r["firstLabel2"])
        self.assertTrue(r["keysUnique"])
        self.assertEqual(r["empty"], 0)


    def test_v3_detect_platform_by_domain(self):
        r = self.run_node("""
          const C = require('./core.js');
          const cases = [
            'https://distrokid.com/hyperfollow/ericjames/enjoy-your-life',
            'https://open.spotify.com/track/abc123?si=xyz',
            'https://www.deezer.com/fr/track/12345',
            'https://music.apple.com/fr/album/enjoy/123?i=456',
            'https://www.youtube.com/watch?v=abc',
            'https://youtu.be/abc',
            'https://www.tiktok.com/@karma/video/123',
            'https://vm.tiktok.com/ZMabc/',
            'https://www.instagram.com/reel/abc/',
            'https://distrokid.com/mymusic/',
            'https://example.com/quelque-chose',
            'open.spotify.com/track/sans-schema',
            'pas un lien'];
          console.log(JSON.stringify(cases.map(u => { const d = C.detectPlatform(u);
            return {field: d.field, label: d.label, known: d.known}; })));
        """)
        self.assertEqual([c["field"] for c in r],
                         ["hyperfollow", "spotify", "deezer", "apple", "youtube", "youtube",
                          "tiktok", "tiktok", "instagram", None, None, "spotify", None])
        self.assertEqual(r[0]["label"], "HyperFollow")
        self.assertTrue(r[9]["known"])       # page DistroKid reconnue, non rangeable
        self.assertFalse(r[10]["known"])     # domaine inconnu
        self.assertFalse(r[12]["known"])     # texte illisible

    def test_v3_multi_links_apply_and_status(self):
        r = self.run_node("""
          const C = require('./core.js');
          const track = {id:'t1', title:'ENJOY YOUR LIFE', artist:'Eric James',
            spotify:'https://open.spotify.com/track/ancien'};
          const pasted = [
            'Voici mes liens :',
            'https://distrokid.com/hyperfollow/ericjames/enjoy-your-life',
            'https://open.spotify.com/track/nouveau',
            'https://www.deezer.com/track/999',
            'https://example.com/inconnu',
            'https://distrokid.com/mymusic/'
          ].join(String.fromCharCode(10));
          const out = C.applyLinks(track, pasted);
          console.log(JSON.stringify({
            results: out.results.map(x => x.field),
            replaced: out.results.find(x => x.field === 'spotify').replaced,
            unknown: out.unknown.map(x => x.label),
            originalUntouched: track.spotify.endsWith('ancien') && !track.hyperfollow,
            status: C.linkStatus(out.track).map(l => [l.field, l.present]),
            empty: C.applyLinks(track, 'rien ici').results.length}));
        """)
        self.assertEqual(r["results"], ["hyperfollow", "spotify", "deezer"])
        self.assertTrue(r["replaced"])
        self.assertEqual(len(r["unknown"]), 2)
        self.assertTrue(r["originalUntouched"])
        self.assertEqual(dict(r["status"]),
                         {"hyperfollow": True, "spotify": True, "deezer": True, "apple": False,
                          "youtube": False, "tiktok": False, "instagram": False})
        self.assertEqual(r["empty"], 0)

    def test_v3_search_links_encoded_and_pack(self):
        r = self.run_node("""
          const C = require('./core.js');
          const track = {title:"J'ai longtemps cru", artist:'S1 PÆRX',
            hyperfollow:'https://distrokid.com/hyperfollow/s1/jai-longtemps-cru',
            spotify:'https://open.spotify.com/track/abc'};
          const links = C.searchLinks(track);
          const pack = C.linkPack(track);
          console.log(JSON.stringify({fields: links.map(l => l.field),
            urls: links.map(l => l.url), pack,
            emptyPack: C.linkPack({title:'X', artist:'Y'})}));
        """)
        self.assertEqual(r["fields"], ["spotify", "deezer", "apple", "youtube", "tiktok"])
        for url in r["urls"]:
            self.assertNotIn(" ", url)
            self.assertIn("P%C3%86RX", url)  # artiste encodé UTF-8
        self.assertTrue(r["urls"][0].startswith("https://open.spotify.com/search/"))
        self.assertTrue(r["urls"][1].startswith("https://www.deezer.com/search/"))
        self.assertTrue(r["urls"][2].startswith("https://music.apple.com/fr/search?term="))
        self.assertTrue(r["urls"][3].startswith("https://www.youtube.com/results?search_query="))
        self.assertIn("+", r["urls"][3])
        self.assertTrue(r["urls"][4].startswith("https://www.tiktok.com/search?q="))
        self.assertIn("J'ai longtemps cru", r["pack"])
        self.assertIn("HyperFollow : https://distrokid.com/hyperfollow/", r["pack"])
        self.assertIn("Spotify : https://open.spotify.com/track/abc", r["pack"])
        self.assertNotIn("Deezer", r["pack"])  # aucun lien inventé
        self.assertEqual(r["emptyPack"], "")

    def test_v4_massive_catalog_import_dedupes_and_paginates(self):
        r = self.run_node("""
          const C = require('./core.js');
          const records = Array.from({length:300}, (_, i) => ({
            title: 'Titre ' + i, artist: i % 2 ? 'KaorMoniX' : 'S E J',
            date: '2026-12-' + String(1 + (i % 28)).padStart(2, '0'),
            hyperfollow: 'https://distrokid.com/hyperfollow/x/t' + i,
            isrc: 'QT6G626' + String(10000 + i), upc: '199938' + String(100000 + i)}));
          records.push(records[0]); // doublon ISRC dans le fichier
          records.push({titre:'Sans ISRC', artiste:'NEXA', date:'2026-12-20'});
          records.push({title:'Sans ISRC', artist:'nexa'}); // doublon titre+artiste
          const existing = [{id:'old', title:'Ancien nom', artist:'KaorMoniX', isrc:'QT6G62610001', scoreManual:{}}];
          const merged = C.mergeCatalog(existing, records, (rec, i) => 'id' + i);
          const state = {tracks: merged.tracks, contents: [], stats: [], curators: [], tasksDone: {}};
          const page = C.catalogQuery(state, {artist:'KaorMoniX', sort:'date', limit:30}, '2026-12-28');
          const search = C.catalogQuery(state, {query:'QT6G62610042', limit:30}, '2026-12-28');
          console.log(JSON.stringify({added:merged.added, updated:merged.updated, skipped:merged.skipped,
            total:merged.total, updatedTitle:merged.tracks[0].title,
            pageTotal:page.total, pageItems:page.items.length, artists:page.artists,
            searchTotal:search.total, searchTitle:search.items[0].track.title}));
        """)
        self.assertEqual(r["total"], 301)          # 300 du fichier (dont 1 déjà présent) + 1 sans ISRC
        self.assertEqual(r["added"], 300)
        self.assertEqual(r["updated"], 1)          # fiche ISRC existante complétée
        self.assertEqual(r["skipped"], 2)          # 2 doublons dans le fichier
        self.assertEqual(r["updatedTitle"], "Titre 1")
        self.assertEqual(r["pageItems"], 30)       # rendu paginé, fluide
        self.assertGreater(r["pageTotal"], 100)
        self.assertIn("KaorMoniX", r["artists"])
        self.assertEqual(r["searchTotal"], 1)
        self.assertEqual(r["searchTitle"], "Titre 42")

    def test_v4_visibility_score_transparent_and_ranking(self):
        r = self.run_node("""
          const C = require('./core.js');
          const fresh = {id:'a', title:'Récent', artist:'KaorMoniX', status:'Sorti (catalogue)',
            releaseDate:'2026-12-26', genre:'Pop', hyperfollow:'https://h', spotify:'https://s',
            deezer:'https://d', apple:'https://a', youtube:'https://y', tiktok:'https://t', instagram:'https://i', scoreManual:{}};
          const old = {id:'b', title:'Ancien', artist:'NEXA', status:'Sorti (catalogue)',
            releaseDate:'2020-01-01', scoreManual:{}};
          const state = {tracks:[old, fresh],
            contents:[{id:'c1', trackId:'a', views:50000, shares:900, saves:700, comments:200, clicks:1500, followers:300, retention:70}],
            stats:[{trackId:'a', date:'2026-12-27', streams:30000, listeners:10000, saves:900, playlistAdds:400}],
            curators:[], tasksDone:{}};
          const va = C.visibilityScore(fresh, state, '2026-12-28');
          const vb = C.visibilityScore(old, state, '2026-12-28');
          const ranked = C.rankedCatalog(state, '2026-12-28');
          console.log(JSON.stringify({a:va.total, b:vb.total, parts:va.parts.map(p=>[p.key,p.points,p.max]),
            maxSum:va.parts.reduce((s,p)=>s+p.max,0), first:ranked[0].track.title, verdict:va.verdict}));
        """)
        self.assertEqual(r["maxSum"], 100)
        self.assertGreater(r["a"], 75)
        self.assertLess(r["b"], 35)
        self.assertEqual(r["first"], "Récent")
        self.assertEqual([p[0] for p in r["parts"]],
                         ["fraicheur", "liens", "clips", "stats", "pitchPlaylist"])

    def test_v4_content_pack_complete_and_regenerable(self):
        r = self.run_node("""
          const C = require('./core.js');
          const track = {title:'La zizanie', artist:'KaorMoniX', genre:'Pop urbaine', mood:'festive',
            story:'Une fête de quartier qui part en vrille joyeuse',
            hyperfollow:'https://distrokid.com/hyperfollow/kaormonix/la-zizanie'};
          const a = C.contentPack(track, 0), b = C.contentPack(track, 1);
          const bare = C.contentPack({title:'X', artist:'Y'}, 0);
          console.log(JSON.stringify({hooks:a.hooks.length, hookTypes:a.hooks.map(h=>h.type),
            captions:Object.keys(a.captions),
            allLink:Object.values(a.captions).every(c=>c.includes('hyperfollow/kaormonix')),
            hashtags:a.captions.tiktok.includes('#kaormonix') && a.captions.tiktok.includes('#tiktokmusique'),
            prompts:a.prompts.chatgpt.includes('9:16') && a.prompts.loremotion.includes('9:16'),
            regenerated:JSON.stringify(a.hooks)!==JSON.stringify(b.hooks),
            validation:a.validation.includes('rien n\\'est publié'),
            bareLink:bare.link}));
        """)
        self.assertEqual(r["hooks"], 3)
        self.assertEqual(r["captions"], ["tiktok", "instagram", "youtube"])
        self.assertTrue(r["allLink"] and r["hashtags"] and r["prompts"])
        self.assertTrue(r["regenerated"] and r["validation"])
        self.assertIn("ajoute le lien HyperFollow", r["bareLink"])  # aucun lien inventé

    def test_v4_calendar_rotation_and_learning(self):
        r = self.run_node("""
          const C = require('./core.js');
          const tracks = Array.from({length:10}, (_, i) => ({id:'t'+i, title:'Titre '+i,
            artist: i % 2 ? 'KaorMoniX' : 'S E J', status:'Sorti (catalogue)',
            releaseDate:'2026-12-' + String(28 - i).padStart(2,'0'),
            hyperfollow:'https://h'+i, spotify:'https://s'+i, scoreManual:{}}));
          const experiments = [];
          for (let i = 0; i < 6; i++) experiments.push({id:'e'+i, trackId:'t1', artist:'KaorMoniX',
            platform:'TikTok', hookType:'Question', date:'2026-12-21', views1:1000, views7:9000 + i});
          experiments.push({id:'e9', trackId:'t0', artist:'S E J', platform:'YouTube Shorts',
            hookType:'Erreur', date:'2026-12-22', views1:100, views7:300});
          const state = {tracks, contents:[], stats:[], curators:[], tasksDone:{}, experiments};
          const cal = C.publicationCalendar(state, '2026-12-28', 7);
          const learn = C.learningInsights(state);
          const bare = C.learningInsights({tracks, experiments:[]});
          console.log(JSON.stringify({n:cal.length, dates:cal.map(c=>c.date),
            platforms:cal.map(c=>c.platform), angles:cal.map(c=>c.angle),
            sameAngleTwice:cal.some((c,i)=>i>0 && c.angle===cal[i-1].angle),
            distinctTracks:new Set(cal.map(c=>c.trackId)).size,
            bestPlatform:learn.bestPlatform.key, bestHook:learn.bestHook.key,
            bestArtist:learn.bestArtist.key, lessons:learn.lessons,
            protocol:bare.protocol.includes('80/20'), bareLessons:bare.lessons.length}));
        """)
        self.assertEqual(r["n"], 7)
        self.assertEqual(r["dates"][0], "2026-12-28")
        self.assertEqual(r["dates"][-1], "2027-01-03")
        self.assertFalse(r["sameAngleTwice"])
        self.assertGreaterEqual(r["distinctTracks"], 4)
        self.assertEqual(r["platforms"].count("TikTok"), 6)  # appris, 1 jour d'exploration
        self.assertEqual(r["bestPlatform"], "TikTok")
        self.assertEqual(r["bestHook"], "Question")
        self.assertEqual(r["bestArtist"], "KaorMoniX")
        self.assertTrue(any("J'ai appris que" in l for l in r["lessons"]))
        self.assertTrue(r["protocol"])
        self.assertEqual(r["bareLessons"], 0)

    def test_v4_distrokid_queue_and_dashboard(self):
        r = self.run_node("""
          const C = require('./core.js');
          const tracks = [
            {id:'a', title:'Sans lien', artist:'KaorMoniX', status:'Sorti (catalogue)', releaseDate:'2026-12-20', scoreManual:{}},
            {id:'b', title:'Prêt', artist:'S E J', status:'Sorti (catalogue)', releaseDate:'2026-12-26',
             hyperfollow:'https://h', spotify:'https://s', deezer:'https://d', apple:'https://a',
             youtube:'https://y', tiktok:'https://t', instagram:'https://i', scoreManual:{}},
            {id:'c', title:'Futur', artist:'NEXA', status:'À préparer', releaseDate:'2027-01-20', scoreManual:{}}];
          const state = {tracks,
            contents:[{id:'c1', trackId:'b', status:'Publié', date:'2026-12-28', views:12000}],
            stats:[], curators:[], tasksDone:{},
            experiments:[{id:'e1', trackId:'b', platform:'TikTok', hookType:'Question',
              date:'2026-12-28', views1:3000, views7:8000}],
            visibilityDone:{}};
          const queue = C.distrokidQueue(state, '2026-12-28');
          const dash = C.visibilityDashboard(state, '2026-12-28');
          console.log(JSON.stringify({kinds:queue.map(q=>q.kind), urls:queue.map(q=>q.url),
            keysUnique:new Set(queue.map(q=>q.key)).size===queue.length,
            tracks:dash.tracks, artists:dash.artists, totalViews:dash.totalViews,
            published:dash.publishedClips, linkRate:dash.linkRate,
            weekDays:dash.week.length, weekViews:dash.week[6].views,
            top:dash.top[0].track.title}));
        """)
        self.assertIn("HyperFollow", r["kinds"])
        self.assertIn("Playlist Spotlight", r["kinds"])
        self.assertIn("Wheel of Playlist", r["kinds"])
        self.assertIn("Pitch Spotify", r["kinds"])
        self.assertTrue(all(u.startswith("https://") for u in r["urls"]))
        self.assertTrue(r["keysUnique"])
        self.assertEqual(r["tracks"], 3)
        self.assertEqual(r["totalViews"], 20000)
        self.assertEqual(r["published"], 1)
        self.assertEqual(r["weekDays"], 7)
        self.assertEqual(r["weekViews"], 20000)
        self.assertEqual(r["top"], "Prêt")

    def test_catalogue_distrokid_reel_239_titres(self):
        r = self.run_node("""
          const cat = require('./catalogue.js');
          const artists = {};
          for (const t of cat.tracks) artists[t.artist] = (artists[t.artist] || 0) + 1;
          const linkFields = ['hyperfollow','spotify','deezer','apple','youtube','tiktok','instagram'];
          const withLinks = cat.tracks.filter(t => linkFields.some(f => t[f]));
          const byTitle = Object.fromEntries(cat.tracks.map(t => [t.title, t]));
          console.log(JSON.stringify({
            total: cat.total, n: cat.tracks.length, artists,
            ranksOk: cat.tracks.every((t, i) => t.catalogRank === i + 1),
            first: cat.tracks[0], last: cat.tracks[238],
            longtemps: byTitle["J'ai longtemps cru"], enjoy: byTitle['Enjoy your life'],
            withLinks: withLinks.map(t => t.title),
            withIsrc: cat.tracks.filter(t => t.isrc).length,
            withUpc: cat.tracks.filter(t => t.upc).length,
            withDate: cat.tracks.filter(t => t.releaseDate).length,
            baseline: cat.baseline}));
        """)
        self.assertEqual(r["total"], 239)
        self.assertEqual(r["n"], 239)
        self.assertEqual(r["artists"], {"KaorMoniX": 7, "SEMPER REX": 5, "S E J": 100,
                                         "KarManoX": 33, "E J S": 94})
        self.assertTrue(r["ranksOk"])
        self.assertEqual(r["first"]["title"], "La zizanie")
        self.assertEqual(r["first"]["artist"], "KaorMoniX")
        self.assertEqual(r["first"]["status"], "En cours de traitement")
        self.assertEqual(r["first"]["isrc"], "QT6G62600169")
        self.assertEqual(r["first"]["hyperfollow"],
                         "https://distrokid.com/hyperfollow/kaormonix/la-zizanie")
        self.assertEqual(r["last"]["title"], "J ai pas envie")
        self.assertEqual(r["last"]["artist"], "S E J")
        self.assertEqual(r["last"]["releaseDate"], "2025-12-26")
        self.assertEqual(r["last"]["upc"], "199938785506")
        self.assertEqual(r["last"]["isrc"], "QT6G92539532")
        self.assertEqual(r["last"]["spotify"],
                         "https://open.spotify.com/album/6z9fXqIwD1y3oJjU6T7w0m")
        self.assertEqual(r["last"]["apple"],
                         "https://music.apple.com/us/album/j-ai-pas-envie-single/1864307137?uo=4")
        self.assertEqual(r["last"]["deezer"], "https://www.deezer.com/album/882711592")
        self.assertEqual(r["last"]["hyperfollow"],
                         "https://distrokid.com/hyperfollow/sej1/j-ai-pas-envie")
        self.assertEqual(r["longtemps"]["artist"], "SEMPER REX")
        self.assertEqual(r["enjoy"]["artist"], "KarManoX")
        # Rien d'inventé : 50 récentes complétées depuis DistroKid + « J ai pas envie ».
        self.assertEqual(len(r["withLinks"]), 51)
        self.assertIn("La zizanie", r["withLinks"])
        self.assertIn("J ai pas envie", r["withLinks"])
        self.assertEqual(r["withIsrc"], 39)   # 37 traitées + La zizanie + J ai pas envie
        self.assertEqual(r["withUpc"], 38)
        self.assertEqual(r["withDate"], 38)
        self.assertEqual(r["baseline"]["date"], "2026-12-28")
        self.assertEqual(r["baseline"]["days365"], 36830)
        self.assertEqual(r["baseline"]["days90"], 20668)
        self.assertEqual(r["baseline"]["days30"], 2241)
        self.assertEqual(r["baseline"]["days7"], 61)
        self.assertEqual(r["baseline"]["dominantPlatform"], "TikTok")
        self.assertEqual(r["baseline"]["peakViews"], 9783)

    def test_migration_catalogue_sans_doublon_ni_ecrasement(self):
        r = self.run_node("""
          const C = require('./core.js');
          const cat = require('./catalogue.js');
          const existing = [
            {id:'old1', title:"J'ai longtemps cru", artist:'S1 PÆRX', status:'Sorti (catalogue)',
             genre:'Genre saisi par Eric-James', hyperfollow:'https://exemple.test/mon-lien',
             scoreManual:{hook:'8'}},
            {id:'old2', title:'ENJOY YOUR LIFE', artist:'Eric James', status:'À préparer',
             genre:'Funk / rap', mood:'joyeuse, envie de vivre', scoreManual:{}},
            {id:'perso', title:'Mon titre perso', artist:'Eric James', status:'À préparer', scoreManual:{}}];
          const m = C.migrateCatalog(existing, cat.tracks, rec => 'dk-' + rec.catalogRank);
          const identities = m.tracks.map(t => C.catalogIdentity(t));
          const old1 = m.tracks.find(t => t.id === 'old1');
          const old2 = m.tracks.find(t => t.id === 'old2');
          const zizanie = m.tracks.find(t => t.title === 'La zizanie');
          console.log(JSON.stringify({added:m.added, total:m.total,
            uniqueIdentities:new Set(identities).size,
            old1Artist:old1.artist, old1Genre:old1.genre, old1Link:old1.hyperfollow,
            old1Rank:old1.catalogRank, old1Hook:old1.scoreManual.hook,
            old2Artist:old2.artist, old2Rank:old2.catalogRank, old2Genre:old2.genre,
            zizanieId:zizanie.id, zizanieRank:zizanie.catalogRank}));
        """)
        self.assertEqual(r["added"], 237)       # 239 - 2 anciens titres fusionnés
        self.assertEqual(r["total"], 240)       # 239 catalogue + 1 titre perso conservé
        self.assertEqual(r["uniqueIdentities"], 240)
        self.assertEqual(r["old1Artist"], "SEMPER REX")
        self.assertEqual(r["old1Genre"], "Genre saisi par Eric-James")   # pas écrasé
        self.assertEqual(r["old1Link"], "https://exemple.test/mon-lien") # pas écrasé
        self.assertEqual(r["old1Rank"], 15)
        self.assertEqual(r["old1Hook"], "8")
        self.assertEqual(r["old2Artist"], "KarManoX")
        self.assertEqual(r["old2Rank"], 20)
        self.assertEqual(r["old2Genre"], "Funk / rap")
        self.assertEqual(r["zizanieId"], "dk-1")
        self.assertEqual(r["zizanieRank"], 1)
        # Drapeau de migration persisté : pas de réinjection après suppression.
        app = read("app.js")
        self.assertIn('const CATALOG_MIGRATION = "distrokid-239-v2-liens50"', app)
        self.assertIn("catalogMigration: CATALOG_MIGRATION", app)
        self.assertIn("s.catalogMigration === CATALOG_MIGRATION) return null", app)
        self.assertIn("s.catalogMigration = CATALOG_MIGRATION", app)

    def test_v5_pro_settings_calendar_weighted_and_scheduled(self):
        r = self.run_node("""
          const C = require('./core.js');
          const tracks = Array.from({length:10}, (_, i) => ({id:'t'+i, title:'Titre '+i,
            artist:'S E J', status:'Sorti (catalogue)', catalogRank:i+1, scoreManual:{}}));
          const state = {tracks, contents:[], stats:[], curators:[], tasksDone:{}, experiments:[]};
          const cal = C.publicationCalendar(state, '2026-12-28', 7); // lundi -> dimanche
          console.log(JSON.stringify({
            weights: C.PRO_WEIGHTS, pattern: C.PRO_PLATFORM_PATTERN,
            platforms: cal.map(c=>c.platform), times: cal.map(c=>c.time),
            angles: cal.map(c=>c.angle), cadences: cal.map(c=>c.cadence),
            sameAngleTwice: cal.some((c,i)=>i>0 && c.angle===cal[i-1].angle),
            sundayTikTok: C.proSchedule('TikTok','2027-01-03'),
            reelsWed: C.proSchedule('Instagram Reels','2026-12-30'),
            shortsFri: C.proSchedule('YouTube Shorts','2027-01-01'),
            stats: C.PRO_STATS.map(x=>[x.stat, x.source])}));
        """)
        self.assertEqual(r["weights"], {"TikTok": 50, "YouTube Shorts": 30, "Instagram Reels": 20})
        self.assertEqual(r["platforms"].count("TikTok"), 4)       # TikTok prioritaire
        self.assertEqual(r["platforms"].count("YouTube Shorts"), 2)
        self.assertEqual(r["platforms"].count("Instagram Reels"), 1)
        self.assertFalse(r["sameAngleTwice"])
        self.assertTrue(all(a in ["Histoire du titre", "Performance", "Moment fort",
                                  "Personnalité de l'artiste", "Coulisses",
                                  "Défi / son à réutiliser"] for a in r["angles"]))
        self.assertIn("18h-21h", r["times"][0])
        self.assertIn("9h00", r["sundayTikTok"])
        self.assertIn("mercredi/jeudi", r["reelsWed"])
        self.assertIn("vendredi", r["shortsFri"])
        joined = " ".join(x[0] + " " + x[1] for x in r["stats"])
        for token in ["106 000", "88 %", "Luminate 2025", "75 %", "+11 %",
                      "67 %", "49 %", "17 %", "Ditto", "7 jours", "43 %"]:
            self.assertIn(token, joined)

    def test_v5_pack_checklist_and_captions(self):
        r = self.run_node("""
          const C = require('./core.js');
          const track = {id:'a', title:'La zizanie', artist:'KaorMoniX', genre:'Pop urbaine',
            mood:'festive', hyperfollow:'https://distrokid.com/hyperfollow/kaormonix/la-zizanie'};
          const pack = C.contentPack(track, 0);
          const bare = C.contentPack({title:'X', artist:'Y'}, 0);
          const allChecked = {hook3s:true, subtitles:true, loop:true, soundName:true,
            pinnedComment:true, replyFirstHour:true};
          const full = C.packChecklist(track, pack, allChecked);
          console.log(JSON.stringify({
            captions: pack.captions,
            hashtagCounts: Object.values(pack.captions).map(c=>(c.match(/#[^\\s#]+/g)||[]).length),
            autoScore: pack.checklist.score,
            autoKeys: pack.checklist.items.filter(i=>i.auto).map(i=>i.key),
            items: pack.checklist.items.map(i=>i.key),
            fullScore: full.score, fullVerdict: full.verdict,
            bareHyperfollow: bare.checklist.items.find(i=>i.key==='hyperfollow').done}));
        """)
        self.assertTrue(all("?" in c and "commentaire" in c for c in r["captions"].values()))
        self.assertTrue(all(3 <= n <= 5 for n in r["hashtagCounts"]))
        self.assertEqual(r["items"], ["hook3s", "subtitles", "loop", "soundName",
                                       "captionQuestion", "hashtags", "hyperfollow",
                                       "pinnedComment", "replyFirstHour"])
        self.assertEqual(sorted(r["autoKeys"]), ["captionQuestion", "hashtags", "hyperfollow"])
        self.assertEqual(r["autoScore"], 33)
        self.assertEqual(r["fullScore"], 100)
        self.assertIn("Pack parfait", r["fullVerdict"])
        self.assertFalse(r["bareHyperfollow"])  # aucun lien inventé, point non coché

    def test_v5_track_pro_plan_completeness_and_phases(self):
        r = self.run_node("""
          const C = require('./core.js');
          const bare = {id:'a', title:'La zizanie', artist:'KaorMoniX', catalogRank:1,
            status:'En cours de traitement',
            hyperfollow:'https://distrokid.com/hyperfollow/kaormonix/la-zizanie',
            isrc:'QT6G62600169', scoreManual:{}};
          const full = {id:'b', title:'Enjoy your life', artist:'KarManoX', catalogRank:20,
            status:'Sorti (catalogue)', genre:'Funk / rap', mood:'joyeuse',
            story:'Un bourdon maladroit qui apprend à profiter de la vie',
            chorusStart:'0:42', isrc:'QT6G62600001',
            hyperfollow:'https://h', spotify:'https://s', deezer:'https://d', apple:'https://a',
            youtube:'https://y', tiktok:'https://t', scoreManual:{}};
          const future = {id:'c', title:'Nouveau', artist:'SEMPER REX', status:'À préparer',
            releaseDate:'2027-01-20', scoreManual:{}};
          const state = {tracks:[bare, full, future], contents:[], stats:[], experiments:[]};
          const planBare = C.trackProPlan(bare, state, '2026-12-28');
          const planFull = C.trackProPlan(full, state, '2026-12-28');
          const planFuture = C.trackProPlan(future, state, '2026-12-28');
          console.log(JSON.stringify({
            barePercent: planBare.completeness.percent,
            bareMissing: planBare.completeness.missing.map(m=>m.field),
            fullPercent: planFull.completeness.percent, fullAngle: planFull.angle,
            fullLang: planFull.language, bareLang: planBare.language,
            platforms: planBare.platforms.map(p=>[p.name, p.weight]),
            actionKinds: planBare.actions.map(a=>a.kind),
            hyperfollowState: planBare.actions[0].state,
            futurePhase: planFuture.phase, futureFirst: planFuture.actions[0],
            releasePhase: C.releasePhase({releaseDate:'2026-12-26'}, '2026-12-28'),
            maintainPhase: C.releasePhase({releaseDate:'2026-12-10'}, '2026-12-28'),
            conversion: planBare.conversion}));
        """)
        self.assertEqual(r["barePercent"], 24)  # HyperFollow 20 + ISRC 4, rien d'inventé
        self.assertIn("spotify", r["bareMissing"])
        self.assertIn("story", r["bareMissing"])
        self.assertEqual(r["fullPercent"], 100)
        self.assertEqual(r["fullAngle"], "Histoire du titre")
        self.assertEqual(r["fullLang"], "en")
        self.assertEqual(r["bareLang"], "fr")
        self.assertEqual(r["platforms"], [["TikTok", 50], ["YouTube Shorts", 30],
                                          ["Instagram Reels", 20]])
        for kind in ["HyperFollow", "Canvas Spotify", "Mini Video", "Carte Promo",
                     "Playlist Spotlight", "Wheel of Playlist"]:
            self.assertIn(kind, r["actionKinds"])
        self.assertEqual(r["hyperfollowState"], "fait")
        self.assertEqual(r["futurePhase"]["label"], "Pré-sortie")
        self.assertEqual(r["futurePhase"]["cadence"], "4-5 posts/semaine")
        self.assertEqual(r["futureFirst"]["kind"], "Pitch Spotify")
        self.assertIn("2027-01-13", r["futureFirst"]["label"])  # J-7
        self.assertEqual(r["releasePhase"]["cadence"], "7-10 posts/semaine")
        self.assertEqual(r["maintainPhase"]["cadence"], "3-5 posts/semaine")
        self.assertEqual(r["conversion"][0], "Vidéo courte (accroche 3 s)")
        self.assertIn("HyperFollow", r["conversion"])

    def test_v5_goals_and_comparison_from_real_baseline(self):
        r = self.run_node("""
          const C = require('./core.js');
          const cat = require('./catalogue.js');
          const tracks = cat.tracks.map((t,i)=>Object.assign({id:'dk-'+(i+1), scoreManual:{}}, t));
          const state = {tracks, contents:[], experiments:[],
            stats:[{trackId:'dk-1', date:'2026-12-27', streams:1500},
                   {trackId:'dk-2', date:'2026-12-27', streams:300}]};
          const goals = C.proGoals(state, cat.baseline);
          const comparison = C.proComparison(cat.baseline);
          const queue = C.distrokidQueue(state, '2026-12-28');
          console.log(JSON.stringify({goals, comparison,
            queueKinds:[...new Set(queue.map(q=>q.kind))],
            queueUrlsOk: queue.every(q=>q.url.startsWith('https://distrokid.com/') ||
                                         q.url.startsWith('https://artists.spotify.com/'))}));
        """)
        goals = {g["label"]: g for g in r["goals"]}
        over = [g for g in r["goals"] if "88 %" in g["label"]][0]
        self.assertEqual((over["current"], over["target"]), (1, 10))
        relaunch = [g for g in r["goals"] if "30 jours" in g["label"]][0]
        self.assertEqual((relaunch["current"], relaunch["target"], relaunch["percent"]),
                         (2241, 10000, 22))
        peak = [g for g in r["goals"] if "7 jours" in g["label"]][0]
        self.assertEqual((peak["current"], peak["target"]), (61, 5000))
        links = [g for g in r["goals"] if "HyperFollow" in g["label"]][0]
        self.assertEqual((links["current"], links["target"]), (51, 239))
        self.assertEqual(len(r["comparison"]), 4)
        self.assertTrue(any("9" in c["mine"] and "783" in c["mine"] for c in r["comparison"]))
        for kind in ["Canvas Spotify", "Mini Video", "Carte Promo"]:
            self.assertIn(kind, r["queueKinds"])
        self.assertTrue(r["queueUrlsOk"])


    def test_liens_distrokid_50_completes_et_migration_existante(self):
        r = self.run_node("""
          const C = require('./core.js');
          const cat = require('./catalogue.js');
          const first50 = cat.tracks.slice(0, 50);
          const rest = cat.tracks.slice(50, 238); // rangs 51..238, hors « J ai pas envie »
          const phenomene = cat.tracks.find(t => t.title === 'Phénomène');
          const zizanie = cat.tracks[0];
          /* Utilisateur existant V5 : 239 titres déjà en localStorage sans les
             liens des 50 récentes, avec données saisies à conserver. */
          const existing = cat.tracks.map(t => ({id:'dk-'+t.catalogRank, title:t.title,
            artist:t.artist, catalogRank:t.catalogRank, status:'Sorti (catalogue)',
            scoreManual:{}}));
          existing[0].isrc = 'QT6G62600169';
          existing[0].hyperfollow = 'https://distrokid.com/hyperfollow/kaormonix/la-zizanie';
          existing[19].genre = 'Funk / rap';           // Enjoy your life, saisi
          existing[14].hyperfollow = 'https://exemple.test/mon-lien'; // saisi, à garder
          const m = C.migrateCatalog(existing, cat.tracks, rec => 'dk-' + rec.catalogRank);
          const byRank = Object.fromEntries(m.tracks.map(t => [t.catalogRank, t]));
          console.log(JSON.stringify({
            first50Hyperfollow: first50.filter(t=>t.hyperfollow).length,
            first50Spotify: first50.filter(t=>t.spotify).length,
            first50Apple: first50.filter(t=>t.apple).length,
            first50Date: first50.filter(t=>t.releaseDate).length,
            first50Isrc: first50.filter(t=>t.isrc).length,
            enCours: first50.filter(t=>t.status==='En cours de traitement').length,
            restWithAnything: rest.filter(t=>t.hyperfollow||t.spotify||t.apple||t.deezer||
                                            t.releaseDate||t.isrc||t.upc).length,
            phenomeneApple: phenomene.apple, phenomeneHyperfollow: phenomene.hyperfollow,
            zizanieIsrc: zizanie.isrc,
            migTotal: m.total, migAdded: m.added,
            migSpotify: m.tracks.filter(t=>t.spotify).length,
            migHyperfollow: m.tracks.filter(t=>t.hyperfollow).length,
            migEnCours: m.tracks.filter(t=>t.status==='En cours de traitement').length,
            migGenreKept: byRank[20].genre, migLinkKept: byRank[15].hyperfollow,
            migDate15: byRank[15].releaseDate, migIsrc15: byRank[15].isrc,
            migIdKept: byRank[30].id}));
        """)
        self.assertEqual(r["first50Hyperfollow"], 50)
        self.assertEqual(r["first50Spotify"], 37)
        self.assertEqual(r["first50Apple"], 37)
        self.assertEqual(r["first50Date"], 37)
        self.assertEqual(r["first50Isrc"], 38)  # 37 traitées + La zizanie déjà connu
        self.assertEqual(r["enCours"], 13)
        self.assertEqual(r["restWithAnything"], 0)  # aucun lien inventé hors relevé
        self.assertIn("my-shady", r["phenomeneApple"])       # anomalie gardée telle quelle
        self.assertIn("my-shady", r["phenomeneHyperfollow"])
        self.assertEqual(r["zizanieIsrc"], "QT6G62600169")   # jamais écrasé par un vide
        # Migration existante : aucun doublon, liens reçus, données saisies intactes.
        self.assertEqual(r["migTotal"], 239)
        self.assertEqual(r["migAdded"], 0)
        self.assertEqual(r["migSpotify"], 38)
        self.assertEqual(r["migHyperfollow"], 51)
        self.assertEqual(r["migEnCours"], 13)
        self.assertEqual(r["migGenreKept"], "Funk / rap")
        self.assertEqual(r["migLinkKept"], "https://exemple.test/mon-lien")
        self.assertEqual(r["migDate15"], "2026-12-02")
        self.assertTrue(r["migIsrc15"])
        self.assertEqual(r["migIdKept"], "dk-30")


if __name__ == "__main__":
    unittest.main()


class TestV6Autopilot(unittest.TestCase):
    """V6 Pilote Autonome : fonctions pures core.js + présence UI + digest."""

    def run_node(self, script):
        out = subprocess.run(["node", "-e", script], capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(out.returncode, 0, out.stderr)
        return json.loads(out.stdout.strip().splitlines()[-1])

    def test_v6_ui_tokens_and_honest_channels(self):
        app = read("app.js")
        for token in ["renderAutopilot", "ensureV6", "autopilotPlan", "publicationQueue",
                      "opportunityPlan", "sunoPrompt", "economySummary", "parseEconomyCSV",
                      "toggle-auto", "autopilot-copy", "autopilot-share", "autopilot-validate",
                      "autopilot-done", "autopilot-regen-angle", "autopilot-copy-claude",
                      "opp-status", "suno-copy", "economy-export-csv", "publicationLog",
                      "Publication automatique", "Pause immédiate du mode auto",
                      "connectés côté Muse", "publication manuelle en 1 tap",
                      "aucune clé ni mot de passe", "https://suno.com/",
                      "Journal des décisions", "File des 7 prochains jours",
                      "Veille opportunités", "Pipeline Suno", "Économie musique",
                      "Autonomie sans tokens"]:
            self.assertIn(token, app)
        self.assertIn('id="open-autopilot"', read("index.html"))
        self.assertEqual(read("index.html").count("data-screen="), 6)  # 6 écrans nav inchangés

    def test_focus_deterministic_rotation_and_processing_excluded(self):
        r = self.run_node("""
          const C = require('./core.js');
          const mk = (id, rank, extra) => Object.assign({id, title:'Titre '+id, artist:'KarManoX',
            status:'Sorti (catalogue)', catalogRank:rank, genre:'pop', mood:'joyeuse',
            hyperfollow:'https://distrokid.com/hyperfollow/x/'+id}, extra||{});
          const state = {tracks:[mk('a',1), mk('b',2), mk('c',3),
            mk('wip',1,{status:'En cours de traitement', title:'En traitement'})],
            contents:[], stats:[], experiments:[], autopilot:{autoPublish:true}};
          const f1 = C.focusTrack(state, '2026-12-30');
          const f2 = C.focusTrack(state, '2026-12-30');
          const rotated = C.focusTrack(state, '2026-12-30',
            {history:[{date:'2026-12-29', trackId:f1.track.id, angle:'Moment fort'}]});
          const plan = C.autopilotPlan(state, '2026-12-30');
          const angles = plan.queue7.map(q=>q.angle), titles = plan.queue7.map(q=>q.title);
          console.log(JSON.stringify({focus:f1.track.id, same:f1.track.id===f2.track.id,
            reasons:f1.reasons.length, rotated:rotated.track.id,
            queue:plan.queue7.length,
            noImmediateAngle:angles.every((a,i)=>i===0||a!==angles[i-1]),
            noImmediateTitle:titles.every((a,i)=>i===0||a!==titles[i-1]),
            packs:plan.packs.map(p=>[p.platform,p.ok,p.weight]),
            journal:plan.journal.length}));
        """)
        self.assertTrue(r["same"])                 # déterministe
        self.assertNotEqual(r["focus"], "wip")     # en traitement = non promouvable
        self.assertGreaterEqual(r["reasons"], 4)   # choix explicable
        self.assertNotEqual(r["rotated"], r["focus"])  # rotation anti-répétition
        self.assertEqual(r["queue"], 7)
        self.assertTrue(r["noImmediateAngle"])
        self.assertTrue(r["noImmediateTitle"])
        self.assertEqual(r["packs"], [["TikTok", True, 50], ["YouTube Shorts", True, 30],
                                       ["Instagram Reels", True, 20]])
        self.assertGreaterEqual(r["journal"], 4)

    def test_pack_real_link_and_refusal_without_link(self):
        r = self.run_node("""
          const C = require('./core.js');
          const withLink = {id:'t', title:'Soleil', artist:'SEMPER REX', genre:'pop', mood:'joyeuse',
            hyperfollow:'https://distrokid.com/hyperfollow/semperrex/soleil'};
          const pack = C.autopilotPack(withLink, 'TikTok', 'Moment fort', {date:'2026-12-30'});
          const refused = C.autopilotPack({id:'x', title:'Sans lien', artist:'S E J'}, 'TikTok', 'Moment fort', {});
          console.log(JSON.stringify({ok:pack.ok, linkInCaption:pack.caption.includes(withLink.hyperfollow),
            hook:!!pack.hook, onScreen:pack.onScreenText===pack.hook,
            hashtags:(pack.hashtags.match(/#/g)||[]).length, keywords:pack.keywords.length,
            time:pack.time, checklist:pack.checklist.items.length,
            refusedOk:refused.ok, refusedError:refused.error}));
        """)
        self.assertTrue(r["ok"])
        self.assertTrue(r["linkInCaption"])
        self.assertTrue(r["hook"] and r["onScreen"])
        self.assertTrue(3 <= r["hashtags"] <= 5)
        self.assertGreater(r["keywords"], 0)
        self.assertTrue(r["time"])
        self.assertGreater(r["checklist"], 0)
        self.assertFalse(r["refusedOk"])
        self.assertIn("aucun lien HyperFollow réel", r["refusedError"])

    def test_publication_queue_statuses_and_pause(self):
        r = self.run_node("""
          const C = require('./core.js');
          const state = {tracks:[{id:'a', title:'Soleil', artist:'KarManoX', status:'Sorti (catalogue)',
            catalogRank:1, hyperfollow:'https://distrokid.com/hyperfollow/x/soleil'}],
            contents:[], stats:[], experiments:[], autopilot:{autoPublish:true}};
          const plan = C.autopilotPlan(state, '2026-12-30');
          const paused = C.publicationQueue(plan, false);
          console.log(JSON.stringify({
            channels:plan.publicationQueue.map(q=>[q.channel,q.status]),
            paused:paused.map(q=>q.status), auto:plan.autoPublish}));
        """)
        self.assertTrue(r["auto"])  # activé par défaut (choix d'Eric-James)
        self.assertEqual(dict(r["channels"]), {
            "tiktok": "waiting_connection", "youtube": "waiting_connection",
            "instagram": "ready_auto", "facebook": "ready_auto", "threads": "ready_auto"})
        self.assertEqual(set(r["paused"]), {"paused"})

    def test_learning_from_real_numbers_only(self):
        r = self.run_node("""
          const C = require('./core.js');
          const empty = C.autopilotLearning({tracks:[], experiments:[], contents:[]});
          const state = {tracks:[{id:'a', title:'Soleil', artist:'KarManoX'}], contents:[],
            experiments:[{trackId:'a', platform:'TikTok', hookType:'Moment fort', date:'2026-12-20', views7:9000},
                         {trackId:'a', platform:'Instagram Reels', hookType:'Performance', date:'2026-12-21', views7:1000}],
            autopilotResults:[{trackId:'a', platform:'TikTok', angle:'Moment fort', date:'2026-12-22',
              time:'19h', views:11000, streams:300, saves:120}]};
          const learned = C.autopilotLearning(state);
          console.log(JSON.stringify({emptyMeasured:empty.measured, emptyDefaults:empty.defaultsLabel,
            measured:learned.measured, bestPlatform:learned.bestPlatform.key,
            bestAngle:learned.bestAngle.key, bestTime:learned.bestTime.key,
            lessons:learned.lessons}));
        """)
        self.assertEqual(r["emptyMeasured"], 0)
        self.assertIn("réglages de départ", r["emptyDefaults"])
        self.assertEqual(r["measured"], 3)
        self.assertEqual(r["bestPlatform"], "TikTok")
        self.assertEqual(r["bestAngle"], "Moment fort")
        self.assertIn("soirée", r["bestTime"])
        self.assertTrue(any("10000 vues en moyenne" in lesson for lesson in r["lessons"]))

    def test_opportunity_scoring_zero_euro_rule(self):
        r = self.run_node("""
          const C = require('./core.js');
          const free = C.scoreOpportunity({cost:0, relevance:5, effort:1, delay:5});
          const paid = C.scoreOpportunity({cost:19, relevance:5, effort:1, delay:5});
          const state = {tracks:[{id:'a', title:'Soleil', artist:'KarManoX', status:'Sorti (catalogue)',
            catalogRank:1, hyperfollow:'https://distrokid.com/hyperfollow/x/soleil'}],
            contents:[], stats:[], experiments:[], opportunityStatus:{'spotify-pitch':'fait'}};
          const plan = C.opportunityPlan(state, '2026-12-30');
          console.log(JSON.stringify({free:free.score, paidExcluded:paid.excluded, paidScore:paid.score,
            n:plan.length, allFree:plan.every(o=>o.cost===0),
            allOfficial:plan.every(o=>/^https:\\/\\//.test(o.url) && /^https:\\/\\//.test(o.sourceUrl)),
            deadlines:plan.map(o=>o.deadline),
            pitchStatus:plan.find(o=>o.id==='spotify-pitch').status,
            suggested:plan[0].suggestedTrack}));
        """)
        self.assertEqual(r["free"], 95)
        self.assertTrue(r["paidExcluded"])
        self.assertEqual(r["paidScore"], 0)
        self.assertGreaterEqual(r["n"], 7)
        self.assertTrue(r["allFree"] and r["allOfficial"])
        self.assertTrue(all("vérifier" in d or "7 jours" in d for d in r["deadlines"]))
        self.assertEqual(r["pitchStatus"], "fait")
        self.assertIn("Soleil", r["suggested"])

    def test_suno_prompt_regenerable_and_checklist(self):
        r = self.run_node("""
          const C = require('./core.js');
          const idea = {title:'Danse cuisine', alias:'SEMPER REX', genre:'funk pop',
            mood:'joyeuse', theme:'danser en cuisinant', angle:'Moment fort', language:'français'};
          const p0 = C.sunoPrompt(idea, 0), p1 = C.sunoPrompt(idea, 1);
          const cl = C.sunoChecklist(idea, {droits:true, audio:true});
          console.log(JSON.stringify({full:p0.full, differs:p0.full!==p1.full,
            aliases:C.SUNO_ALIASES, statuses:C.SUNO_STATUSES,
            score:cl.score, ready:cl.ready,
            droits:cl.items[0].detail}));
        """)
        self.assertIn("SEMPER REX", r["full"])
        self.assertIn("danser en cuisinant", r["full"])
        self.assertTrue(r["differs"])
        self.assertEqual(r["aliases"], ["KarManoX", "SEMPER REX", "S E J", "E J S", "KaorMoniX"])
        self.assertEqual(r["statuses"], ["idée", "généré", "à retravailler", "prêt DistroKid", "distribué"])
        self.assertEqual(r["score"], 33)
        self.assertFalse(r["ready"])
        self.assertIn("Point de contrôle", r["droits"])

    def test_economy_totals_and_csv_import(self):
        r = self.run_node("""
          const C = require('./core.js');
          const entries = [
            {date:'2026-11-05', trackTitle:'Soleil', platform:'DistroKid', type:'revenu', amount:12.50},
            {date:'2026-12-05', trackTitle:'Soleil', platform:'DistroKid', type:'revenu', amount:7.50},
            {date:'2026-12-06', trackTitle:'Lune', platform:'TikTok', type:'revenu', amount:5},
            {date:'2026-12-07', trackTitle:'', platform:'Autre', type:'coût', amount:0}];
          const sum = C.economySummary(entries);
          const parsed = C.parseEconomyCSV(
            'date,titre,plateforme,type,montant,label\\n2026-12-10,Soleil,DistroKid,revenu,"3,25",relevé\\nligne,sans,montant,,,',
            [{id:'a', title:'Soleil'}]);
          console.log(JSON.stringify({revenue:sum.revenue, cost:sum.cost, balance:sum.balance,
            byTrack:sum.byTrack.map(x=>[x.key,x.balance]), byMonth:sum.byMonth.map(x=>x.key),
            empty:C.economySummary([]).empty,
            imported:parsed.entries, skipped:parsed.skipped}));
        """)
        self.assertEqual((r["revenue"], r["cost"], r["balance"]), (25, 0, 25))
        self.assertEqual(r["byTrack"][0], ["Soleil", 20])
        self.assertEqual(r["byMonth"], ["2026-11", "2026-12"])
        self.assertTrue(r["empty"])
        self.assertEqual(len(r["imported"]), 1)
        self.assertEqual(r["imported"][0]["trackId"], "a")
        self.assertEqual(r["imported"][0]["amount"], 3.25)
        self.assertEqual(r["skipped"], 1)

    def test_digest_script_on_export(self):
        import tempfile
        state = {"autopilot": {"autoPublish": True, "lastPlan": {
                     "date": "2026-12-30", "focusTitle": "Soleil", "artist": "KarManoX",
                     "angle": "Moment fort", "journal": ["Titre focus expliqué."],
                     "publicationQueue": [{"label": "TikTok",
                         "statusLabel": "En attente de connexion auto"}],
                     "queue7": []}},
                 "publicationLog": [], "autopilotResults": [], "experiments": [],
                 "opportunityStatus": {}, "sunoIdeas": [],
                 "economy": [{"type": "revenu", "amount": 12.5}]}
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False,
                                         encoding="utf-8") as handle:
            json.dump(state, handle)
            path = handle.name
        try:
            out = subprocess.run(["python3", os.path.join(ROOT, "tools", "autopilot_digest.py"), path],
                                 capture_output=True, text=True)
        finally:
            os.unlink(path)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertIn("« Soleil »", out.stdout)
        self.assertIn("Publication automatique : ACTIVÉE", out.stdout)
        self.assertIn("12,50 €", out.stdout)


class TestV61Fixes(unittest.TestCase):
    """V6.1 : angle synchronisé partout, Suno visible, carte du jour, liens."""

    def run_node(self, script):
        out = subprocess.run(["node", "-e", script], capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(out.returncode, 0, out.stderr)
        return json.loads(out.stdout.strip().splitlines()[-1])

    def test_angle_sync_after_regen_done_and_rotation(self):
        r = self.run_node("""
          const C = require('./core.js');
          const mk = (id, rank) => ({id, title:'Titre '+id, artist:'KarManoX',
            status:'Sorti (catalogue)', catalogRank:rank, genre:'pop', mood:'joyeuse',
            hyperfollow:'https://distrokid.com/hyperfollow/x/'+id});
          const state = {tracks:[mk('a',1), mk('b',2), mk('c',3)],
            contents:[], stats:[], experiments:[],
            autopilot:{autoPublish:true, angleSeeds:{}, history:[]}};
          const base = C.autopilotPlan(state, '2026-12-30');
          const focusId = base.focus.track.id;
          /* Régénération TikTok + Reels, comme les clics du test réel. */
          state.autopilot.angleSeeds['2026-12-30|TikTok|'+focusId] = 1;
          state.autopilot.angleSeeds['2026-12-30|Instagram Reels|'+focusId] = 2;
          const plan = C.autopilotPlan(state, '2026-12-30');
          const packAngle = pf => plan.packs.find(p=>p.platform===pf).angle;
          const queueAngle = ch => plan.publicationQueue.find(q=>q.channel===ch).angle;
          /* « Fait / publié » TikTok : le journal prend l'angle du pack. */
          const log = [{channel:'tiktok', platform:'TikTok', trackId:focusId,
            angle:packAngle('TikTok'), status:'publié'}];
          state.autopilot.history.push({date:'2026-12-30', trackId:focusId,
            angle:packAngle('TikTok')});
          const rotated = C.autopilotPlan(state, '2026-12-30');
          const rPack = pf => rotated.packs.find(p=>p.platform===pf).angle;
          const rQueue = ch => rotated.publicationQueue.find(q=>q.channel===ch).angle;
          console.log(JSON.stringify({
            focus:focusId,
            regenChanged:packAngle('TikTok')!==base.packs[0].angle,
            packTikTok:packAngle('TikTok'), queue7:plan.queue7[0].angle,
            queue7Platform:plan.queue7[0].platform,
            pubTikTok:queueAngle('tiktok'), pubShorts:queueAngle('youtube'),
            packShorts:packAngle('YouTube Shorts'),
            pubInsta:queueAngle('instagram'), pubFb:queueAngle('facebook'),
            pubThreads:queueAngle('threads'), packReels:packAngle('Instagram Reels'),
            journalHasAngles:['TikTok','YouTube Shorts','Instagram Reels']
              .every(pf=>plan.journal[1].includes(pf+' « '+packAngle(pf)+' »')),
            logAngle:log[0].angle,
            rotatedFocus:rotated.focus.track.id,
            rotatedSync:rotated.queue7[0].angle===rPack('TikTok') &&
              rQueue('tiktok')===rPack('TikTok') &&
              rQueue('facebook')===rPack('Instagram Reels') &&
              rotated.journal[1].includes('TikTok « '+rPack('TikTok')+' »')}));
        """)
        self.assertTrue(r["regenChanged"])
        self.assertEqual(r["queue7Platform"], "TikTok")
        # pack = file 7 jours = file par canal = journal, après régénération
        self.assertEqual(r["packTikTok"], r["queue7"])
        self.assertEqual(r["packTikTok"], r["pubTikTok"])
        self.assertEqual(r["packTikTok"], r["logAngle"])
        self.assertEqual(r["packShorts"], r["pubShorts"])
        self.assertEqual(r["packReels"], r["pubInsta"])
        self.assertEqual(r["packReels"], r["pubFb"])
        self.assertEqual(r["packReels"], r["pubThreads"])
        self.assertTrue(r["journalHasAngles"])
        # après « Fait » et rotation du focus, toujours synchronisé
        self.assertNotEqual(r["rotatedFocus"], r["focus"])
        self.assertTrue(r["rotatedSync"])

    def test_suno_regen_visible_variation_each_seed(self):
        r = self.run_node("""
          const C = require('./core.js');
          const idea = {title:'Danse cuisine', alias:'SEMPER REX', genre:'funk pop',
            mood:'joyeuse', theme:'danser en cuisinant', angle:'Moment fort',
            language:'français'};
          const prompts = [0,1,2,3,4,5].map(s=>C.sunoPrompt(idea, s));
          console.log(JSON.stringify({
            consecutiveDiffer:prompts.every((p,i)=>i===0||p.full!==prompts[i-1].full),
            styleDiffer:prompts.every((p,i)=>i===0||p.style!==prompts[i-1].style),
            variants:prompts.map(p=>p.full.split('\\n')[0]),
            deterministic:C.sunoPrompt(idea, 3).full===prompts[3].full}));
        """)
        self.assertTrue(r["consecutiveDiffer"])
        self.assertTrue(r["styleDiffer"])
        self.assertEqual(len(set(r["variants"])), 6)
        self.assertTrue(r["deterministic"])

    def test_hyperfollow_opportunity_real_link_and_labels(self):
        r = self.run_node("""
          const C = require('./core.js');
          const withLink = {tracks:[{id:'a', title:'Soleil', artist:'KarManoX',
            status:'Sorti (catalogue)', catalogRank:1,
            hyperfollow:'https://distrokid.com/hyperfollow/karmanox/soleil'}],
            contents:[], stats:[], experiments:[]};
          const opp = C.opportunityPlan(withLink, '2026-12-30')
            .find(o=>o.id==='distrokid-hyperfollow');
          console.log(JSON.stringify({openUrl:opp.openUrl, openLabel:opp.openLabel}));
        """)
        self.assertEqual(r["openUrl"],
                         "https://distrokid.com/hyperfollow/karmanox/soleil")
        self.assertIn("HyperFollow du titre focus", r["openLabel"])
        app = read("app.js")
        self.assertIn("Titre du jour : « ", app)          # carte Aujourd'hui
        self.assertIn("o.openUrl || o.url", app)
        self.assertIn("doneAngle", app)                   # journal = angle du pack
        self.assertNotIn("line-through", read("styles.css"))  # auto ✓ non barré
