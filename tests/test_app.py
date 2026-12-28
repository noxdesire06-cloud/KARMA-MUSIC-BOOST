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

    def test_five_screens_and_backup(self):
        html = read("index.html")
        for screen in ["today", "tracks", "content", "playlists", "stats", "backup"]:
            self.assertIn(f'id="screen-{screen}"', html)
        self.assertEqual(html.count("data-screen="), 5)

    def test_official_platform_links(self):
        app = read("app.js")
        for url in ["https://distrokid.com/", "https://artists.spotify.com/",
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
        self.assertRegex(config, r'supabasePublishableKey: "sb_publishable_[^"]+"')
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


if __name__ == "__main__":
    unittest.main()
