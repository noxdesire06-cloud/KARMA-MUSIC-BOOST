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
        for rel in ["index.html", "styles.css", "app.js", "core.js", "config.js",
                    "manifest.webmanifest", "sw.js", "icon.svg",
                    "icons/icon-192.png", "icons/icon-512.png",
                    "supabase/schema.sql", ".github/workflows/deploy.yml",
                    "README.md", "DEPLOIEMENT.md"]:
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
        for asset in ["index.html", "styles.css", "app.js", "core.js", "config.js"]:
            self.assertIn(asset, sw)
        self.assertIn("addEventListener(\"fetch\"", sw)

    def test_relative_paths_only(self):
        html = read("index.html")
        self.assertNotRegex(html, r'(?:src|href)="/')
        self.assertIn('name="viewport"', html)

    def test_six_screens_and_backup(self):
        html = read("index.html")
        for screen in ["today", "tracks", "content", "playlists", "stats", "pilotage", "connections", "backup"]:
            self.assertIn(f'id="screen-{screen}"', html)
        self.assertEqual(html.count("data-screen="), 6)

    def test_v3_marker_and_cache_bump(self):
        self.assertIn("V3", read("index.html"))
        self.assertIn("version-badge", read("index.html"))
        self.assertIn("Pilotage", read("index.html"))
        self.assertIn("Connexions", read("index.html"))
        self.assertIn('CACHE = "karma-music-boost-v3"', read("sw.js"))
        app = read("app.js")
        for token in ["renderPilotage", "healthScore", "nextBestAction", "recommendations",
                      "hookLab", "plan28", "regen-hooks", "copy-hook", "start-plan",
                      "renderConnections", "paste-links", "copy-pack", "share-pack",
                      "artistAccounts", "data-account-key", "linkStatus", "searchLinks"]:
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
        self.assertIn("J'ai longtemps cru", app)
        self.assertIn("S1 PÆRX", app)
        self.assertIn("ENJOY YOUR LIFE", app)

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
        for rel in ["app.js", "core.js", "config.js", "sw.js"]:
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


if __name__ == "__main__":
    unittest.main()
