"""Offline tests: a small fake HRES API on localhost, no key and no network needed."""

import base64
import contextlib
import io
import json
import os
import re
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

import hres  # noqa: E402
from hres import cli, compat  # noqa: E402

PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
SEEN = []


class Fake(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, body, content_type="application/json", headers=None):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(data)

    def handle_any(self, method):
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length)
        SEEN.append((method, self.path, dict(self.headers), body))
        if self.headers.get("X-Api-Key") != "hres_test":
            return self.reply(403, {"errors": [{"code": "invalid_api_key", "title": "Invalid API key"}]})
        if self.path == "/v1.0/removebg":
            if b"nothing" in body:
                return self.reply(400, {"errors": [{"code": "unknown_foreground", "title": "No foreground"}]})
            return self.reply(200, PNG, "image/png", {"X-Width": "1", "X-Height": "1", "X-Credits-Charged": "1",
                                                      "X-Foreground-Width": "1", "X-Type": "product"})
        if self.path.startswith("/v2/jobs/job_1/results/0"):
            return self.reply(200, PNG, "image/png")
        if self.path.startswith("/v2/jobs/job_1"):
            return self.reply(200, job("succeeded"))
        if self.path.startswith("/v2/jobs"):
            if b"scene_category_mismatch" in body or b"never" in body:
                return self.reply(202, dict(job("failed"), error={"code": "not_accepted", "title": "Declined"}))
            return self.reply(202, job("queued"))
        if self.path == "/v2/account":
            return self.reply(200, {"credits": {"balance": 5, "free_photos": 2, "reserved": 0}})
        if self.path == "/v2/scenes":
            return self.reply(200, {"data": [{"id": "studio--a"}], "apparel": [{"id": "apparel--b"}]})
        return self.reply(404, {"errors": [{"code": "not_found", "title": "Not found"}]})

    def do_POST(self):
        self.handle_any("POST")

    def do_GET(self):
        self.handle_any("GET")


def job(status):
    return {"id": "job_1", "status": status, "credits": {"charged": 1, "free": False},
            "results": [{"content_type": "image/png", "width": 1, "height": 1}] if status == "succeeded" else []}


class HresTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = "http://127.0.0.1:%d" % cls.server.server_port

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        SEEN.clear()
        self.dir = tempfile.TemporaryDirectory()
        self.photo = os.path.join(self.dir.name, "mug.jpg")
        with open(self.photo, "wb") as f:
            f.write(b"\xff\xd8\xff fake jpeg")
        self.client = hres.Client("hres_test", base_url=self.url, max_retries=0)

    def tearDown(self):
        self.dir.cleanup()

    def test_remove_background(self):
        result = self.client.remove_background(self.photo, bg_color="white", crop=True)
        self.assertEqual(result.content, PNG)
        self.assertEqual((result.width, result.credits_charged, result.free), (1, 1.0, False))
        method, path, headers, body = SEEN[-1]
        self.assertEqual(path, "/v1.0/removebg")
        self.assertIn(b'name="image_file"; filename="mug.jpg"', body)
        self.assertIn(b'name="size"\r\n\r\nauto', body)
        self.assertIn(b'name="crop"\r\n\r\ntrue', body)

    def test_url_source(self):
        self.client.remove_background("https://example.com/a.jpg")
        self.assertIn(b"image_url=https", SEEN[-1][3])

    def test_errors(self):
        with self.assertRaises(hres.HresError) as caught:
            self.client.remove_background(b"nothing")
        self.assertEqual((caught.exception.status, caught.exception.code), (400, "unknown_foreground"))
        with self.assertRaises(hres.HresError) as caught:
            hres.Client("wrong", base_url=self.url, max_retries=0).account()
        self.assertEqual(caught.exception.status, 403)

    def test_white_background_job(self):
        result = self.client.white_background(self.photo)
        self.assertEqual(result.content, PNG)
        self.assertEqual(result.job["id"], "job_1")
        posted = json.loads(SEEN[0][3])
        self.assertEqual(posted["op"], "white_background")
        self.assertIn("image_file_b64", posted["input"])
        self.assertTrue(SEEN[0][2].get("Idempotency-Key"))

    def test_scene_and_failed_job(self):
        self.client.scene(image_url="https://example.com/a.jpg", scene_id="studio--a")
        self.assertEqual(json.loads(SEEN[0][3])["params"], {"scene_id": "studio--a"})
        with self.assertRaises(hres.HresError) as caught:
            self.client.scene_text(image_url="https://example.com/never.jpg", prompt="never")
        self.assertEqual(caught.exception.code, "not_accepted")

    def test_removebg_compatible_class(self):
        endpoint = compat.API_ENDPOINT
        compat.API_ENDPOINT = self.url + "/v1.0/removebg"
        try:
            out = os.path.join(self.dir.name, "no-bg.png")
            rmbg = hres.RemoveBg("hres_test", os.path.join(self.dir.name, "error.log"))
            self.assertIsNone(rmbg.remove_background_from_img_file(self.photo, new_file_name=out))
            with open(out, "rb") as f:
                self.assertEqual(f.read(), PNG)
            body = SEEN[-1][3]
            self.assertIn(b'name="size"\r\n\r\nregular', body)
            self.assertNotIn(b'name="roi"', body)
            data = rmbg.remove_background_from_img_url("https://example.com/a.jpg", return_bytes=True,
                                                       new_file_name=None)
            self.assertEqual(data, PNG)
        finally:
            compat.API_ENDPOINT = endpoint

    def test_cli(self):
        original = hres.client.API_URL
        init = hres.Client.__init__

        def local(client, api_key=None, base_url=original, **kwargs):
            init(client, api_key or "hres_test", base_url=self.url, max_retries=0)

        hres.Client.__init__ = local
        try:
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(cli.main([self.photo]), 0)
                self.assertEqual(cli.main([self.photo]), 0)  # skipped: exists
                self.assertEqual(cli.main(["white", self.photo, "--output-directory", self.dir.name + "/w"]), 0)
                self.assertEqual(cli.main(["account"]), 0)
                self.assertEqual(cli.main(["scenes"]), 0)
            text = out.getvalue()
            self.assertTrue(os.path.exists(os.path.join(self.dir.name, "mug-no-bg.png")))
            self.assertTrue(os.path.exists(os.path.join(self.dir.name, "w", "mug.jpg")))
            self.assertIn("skipped", text)
            self.assertIn("credits: 5", text)
            self.assertIn("apparel--b", text)
            self.assertEqual(len([s for s in SEEN if s[1] == "/v1.0/removebg"]), 1)
        finally:
            hres.Client.__init__ = init


class VersionTest(unittest.TestCase):
    def test_versions_match(self):
        root = os.path.join(os.path.dirname(__file__), "..", "..")
        with open(os.path.join(root, "js", "package.json")) as f:
            self.assertEqual(json.load(f)["version"], hres.__version__)
        with open(os.path.join(root, "js", "src", "client.cjs")) as f:
            self.assertEqual(re.search(r"VERSION = '([^']+)'", f.read()).group(1), hres.__version__)


if __name__ == "__main__":
    unittest.main()
