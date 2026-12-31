"""Search pages and stories are replaced here, so these checks never use the network."""
import json
import os
from unittest import TestCase
from unittest.mock import patch
from urllib.parse import quote

from backend import live, news

STORY = "https://www.thedailystar.net/a"


def feed(*links):
    return "<rss>" + "".join(
        f"<item><title>Story {n}</title><link>http://www.bing.com/x?url={quote(url)}&amp;c=1</link>"
        f"<pubDate>Mon, 0{n + 1} Jun 2026 07:00:00 GMT</pubDate></item>" for n, url in enumerate(links)) + "</rss>"


class News(TestCase):
    def setUp(self):
        live._kept.clear()
        self.enterContext(patch.dict(os.environ, PK_LIVE="1", GEMINI_API_KEY=""))
        self.asked, self.pages = [], {}
        self.links = [STORY]
        self.enterContext(patch.object(news, "fetch", self.fetch))

    def fetch(self, url, size=0):
        self.asked.append(url)
        if url.startswith(news.SEARCH):
            return feed(*self.links)
        if url not in self.pages:
            raise OSError("offline")
        return self.pages[url]

    def test_name_must_be_in_the_story(self):
        self.pages[STORY] = "<script>Blue Harbor</script><p>Police sued Green Field Travels.</p>"
        self.assertEqual(news.search("Blue Harbor", True), [])
        self.pages[STORY] = "<p>Police sued Blue-Harbor Ltd over fees.</p>"
        found = news.search("Blue Harbor", True)
        self.assertEqual([(x["source"], x["date"], x["label"]) for x in found], [("The Daily Star", "2026-06-01", "mentioned")])
        self.assertIn("Blue-Harbor", found[0]["quote"])
        self.assertNotIn("passage", found[0])

    def test_only_known_newsrooms_are_opened(self):
        self.links = ["https://evil.example/a", "http://www.thedailystar.net/b", "https://127.0.0.1/c",
                      "https://www.thedailystar.net@evil.example/d"]
        self.assertEqual(news.search("Blue Harbor", True), [])
        self.assertTrue(all(url.startswith(news.SEARCH) for url in self.asked))

    def test_ai_only_sorts(self):
        self.pages[STORY] = "<p>Police sued Blue Harbor Ltd.</p>"
        with patch.dict(os.environ, GEMINI_API_KEY="x"):
            for label, expected in (("accused", ["accused"]), ("invented", ["mentioned"]), ("other_company", [])):
                reply = [{"text": json.dumps([{"i": 0, "label": label}, {"i": 7, "label": "accused"}])}]
                with patch.object(news, "ask", return_value=reply):
                    self.assertEqual([x["label"] for x in news.search("Blue Harbor", True)], expected)
            with patch.object(news, "ask", return_value=[{"text": "broken"}]):
                self.assertEqual(news.search("Blue Harbor", True)[0]["label"], "mentioned")

    def test_only_the_name_leaves(self):
        self.links = []
        news.look("Malaysia. Employer: Blue Harbor Sdn Bhd. Call 01700000000, passport AB1234567, MYR 1700")
        self.assertTrue(self.asked)
        for url in self.asked:
            self.assertIn("Blue%20Harbor", url)
            for private in ("0170", "AB12", "1700"):
                self.assertNotIn(private, url)

    def test_names_in_one_line(self):
        text = "Malaysia. Agency: Green Field International RL 549. Employer: Blue Harbor Sdn. Bhd. Position: Packing. Monthly MYR 2700"
        self.assertEqual(news.names(text), [("Green Field International", True), ("Blue Harbor", False)])
        self.assertEqual(news.analyze(news.Check(offer=text))["stated"]["jobs"], ["Packing"])

    def test_common_words_are_not_searched(self):
        self.assertIsNone(news.short("International Trading Ltd"))
        self.assertEqual(news.look("Driver, Qatar")["state"], "no_name")

    def test_search_down(self):
        with patch.object(news, "fetch", side_effect=OSError):
            self.assertEqual(news.look("Employer: Blue Harbor Sdn Bhd")["results"][0]["state"], "offline")
