"""HRES API client: background removal, white backgrounds, Amazon main images and AI scenes.

Docs: https://api.hresyurii.com  ·  API keys: https://api.hresyurii.com/keys
"""

from __future__ import annotations

import base64
import json
import os
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Dict, Optional

import requests

from ._version import __version__

API_URL = "https://api.hresyurii.com"
USER_AGENT = "hres-python/%s (+https://github.com/hresyurii/background-removal-api)" % __version__

_FINAL = ("succeeded", "failed", "canceled", "expired")


class HresError(Exception):
    """An error answer of the HRES API. Nothing is charged for it."""

    def __init__(self, status: Optional[int], code: str, title: str, detail: str = "", job: Optional[dict] = None):
        self.status = status
        self.code = code
        self.title = title
        self.detail = detail
        self.job = job
        message = "%s: %s" % (code, title)
        if detail and detail != title:
            message += " (%s)" % detail
        if status:
            message = "HTTP %s %s" % (status, message)
        super().__init__(message)

    @classmethod
    def from_response(cls, response: "requests.Response") -> "HresError":
        try:
            error = response.json()["errors"][0]
        except (ValueError, KeyError, IndexError, TypeError):
            error = {}
        return cls(
            response.status_code,
            error.get("code") or "http_%s" % response.status_code,
            error.get("title") or response.reason or "Request failed",
            error.get("detail") or "",
        )


@dataclass
class Result:
    """A finished image."""

    content: bytes
    content_type: str
    width: Optional[int] = None
    height: Optional[int] = None
    credits_charged: float = 0
    free: bool = False
    foreground: Optional[Dict[str, int]] = None
    job: Optional[dict] = field(default=None, repr=False)

    def save(self, path) -> str:
        """Write the image to ``path`` and return the path."""
        with open(path, "wb") as out:
            out.write(self.content)
        return os.fspath(path)

    def __bytes__(self) -> bytes:
        return self.content

    @property
    def extension(self) -> str:
        return {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "application/zip": ".zip"}.get(
            self.content_type.split(";")[0].strip(), ".bin")


def _value(v: Any) -> str:
    if isinstance(v, bool):
        return "true" if v else "false"
    return str(v)


def _read_source(image, image_url, image_b64):
    """Return ("file", (name, bytes)), ("url", url) or ("b64", text) for the one source given."""
    given = [x for x in (image, image_url, image_b64) if x is not None]
    if len(given) != 1:
        raise ValueError("give exactly one of image, image_url or image_b64")
    if image_url is not None:
        return "url", image_url
    if image_b64 is not None:
        return "b64", image_b64
    if isinstance(image, str) and image.lower().startswith(("http://", "https://")):
        return "url", image
    if isinstance(image, (bytes, bytearray, memoryview)):
        return "file", ("image", bytes(image))
    if hasattr(image, "read"):
        name = os.path.basename(str(getattr(image, "name", "") or "image"))
        return "file", (name, image.read())
    with open(image, "rb") as handle:
        return "file", (os.path.basename(os.fspath(image)), handle.read())


class Client:
    """Client for the HRES API.

    >>> from hres import Client
    >>> client = Client("hres_...")            # or set HRES_API_KEY
    >>> client.remove_background("photo.jpg").save("no-bg.png")
    >>> client.white_background("photo.jpg").save("white.jpg")
    >>> client.scene("photo.jpg").save("scene.png")
    """

    def __init__(self, api_key: Optional[str] = None, base_url: str = API_URL, timeout: float = 120,
                 max_retries: int = 2, session: Optional[requests.Session] = None):
        self.api_key = api_key or os.environ.get("HRES_API_KEY")
        if not self.api_key:
            raise ValueError("no API key: pass api_key or set HRES_API_KEY "
                             "(get one at https://api.hresyurii.com/keys)")
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.max_retries = max_retries
        self.session = session or requests.Session()

    # -- HTTP ----------------------------------------------------------

    def _request(self, method: str, path: str, **kwargs) -> requests.Response:
        headers = {"X-Api-Key": self.api_key, "User-Agent": USER_AGENT}
        headers.update(kwargs.pop("headers", None) or {})
        kwargs.setdefault("timeout", self.timeout)
        attempt = 0
        while True:
            try:
                response = self.session.request(method, self.base_url + path, headers=headers, **kwargs)
            except requests.RequestException as error:
                raise HresError(None, "connection_error", "Could not reach the HRES API", str(error)) from error
            if response.status_code in (429, 503) and attempt < self.max_retries:
                try:
                    wait = float(response.headers.get("Retry-After", "5"))
                except ValueError:
                    wait = 5.0
                if wait <= 60:
                    attempt += 1
                    time.sleep(max(wait, 1.0))
                    continue
            if response.status_code >= 400:
                raise HresError.from_response(response)
            return response

    # -- background removal (remove.bg-compatible v1) ------------------

    def remove_background(self, image=None, *, image_url: Optional[str] = None, image_b64: Optional[str] = None,
                          bg_image_file=None, **params) -> Result:
        """Remove the background. 1 credit per photo.

        ``image`` is a path, bytes, a file object or an http(s) URL. ``params`` are the remove.bg
        parameters: size (default "auto" = full size, same price), format, bg_color, crop,
        crop_margin, scale, position, roi, channels, type, type_level, semitransparency, bg_image_url.
        """
        kind, source = _read_source(image, image_url, image_b64)
        fields = {k: _value(v) for k, v in params.items() if v is not None}
        fields.setdefault("size", "auto")
        files = {}
        if kind == "file":
            files["image_file"] = source
        elif kind == "url":
            fields["image_url"] = source
        else:
            fields["image_file_b64"] = source
        if bg_image_file is not None:
            files["bg_image_file"] = _read_source(bg_image_file, None, None)[1]
        response = self._request("POST", "/v1.0/removebg", data=fields, files=files or None)
        headers = response.headers
        foreground = None
        if headers.get("X-Foreground-Width"):
            foreground = {k: int(headers.get("X-Foreground-" + k.capitalize(), 0))
                          for k in ("top", "left", "width", "height")}
        charged = float(headers.get("X-Credits-Charged", "0") or 0)
        return Result(
            content=response.content,
            content_type=headers.get("Content-Type", "image/png"),
            width=int(headers["X-Width"]) if headers.get("X-Width") else None,
            height=int(headers["X-Height"]) if headers.get("X-Height") else None,
            credits_charged=charged,
            free=charged == 0,
            foreground=foreground,
        )

    # -- jobs (v2) -------------------------------------------------------

    def create_job(self, op: str, image=None, *, image_url: Optional[str] = None, image_b64: Optional[str] = None,
                   job_id: Optional[str] = None, upload_id: Optional[str] = None, params: Optional[dict] = None,
                   webhook_url: Optional[str] = None, metadata: Optional[dict] = None,
                   idempotency_key: Optional[str] = None, wait: int = 0) -> dict:
        """Create a v2 job and return it (``wait``: seconds the server holds the request, up to 60)."""
        headers = {"Idempotency-Key": idempotency_key or uuid.uuid4().hex}
        extra = {}
        if params:
            extra["params"] = params
        if webhook_url:
            extra["webhook_url"] = webhook_url
        if metadata:
            extra["metadata"] = metadata
        query = {"wait": wait} if wait else None
        reference = {"job_id": job_id} if job_id else {"upload_id": upload_id} if upload_id else None
        if reference is None:
            kind, source = _read_source(image, image_url, image_b64)
            if kind == "file" and len(source[1]) > 8 * 1024 * 1024:
                data = {"op": op}
                data.update({k: v if isinstance(v, str) else json.dumps(v) for k, v in extra.items()})
                return self._request("POST", "/v2/jobs", params=query, headers=headers, data=data,
                                     files={"image_file": source}).json()
            if kind == "url":
                reference = {"image_url": source}
            elif kind == "b64":
                reference = {"image_file_b64": source}
            else:
                reference = {"image_file_b64": base64.b64encode(source[1]).decode("ascii")}
        elif image is not None or image_url is not None or image_b64 is not None:
            raise ValueError("give either an image or job_id / upload_id, not both")
        body = dict(extra, op=op, input=reference)
        return self._request("POST", "/v2/jobs", params=query, headers=headers, json=body).json()

    def get_job(self, job_id: str, wait: int = 0) -> dict:
        return self._request("GET", "/v2/jobs/" + job_id, params={"wait": wait} if wait else None).json()

    def run(self, op: str, image=None, *, wait_timeout: float = 600, **kwargs) -> Result:
        """Create a job, wait until it ends and download its result. Failed jobs are not charged."""
        deadline = time.monotonic() + wait_timeout
        job = self.create_job(op, image, wait=min(60, int(self.timeout - 10)) or 1, **kwargs)
        while job["status"] not in _FINAL:
            if time.monotonic() > deadline:
                raise HresError(None, "wait_timeout", "The job has not finished yet",
                                "job %s is still %s; read it later with get_job()" % (job["id"], job["status"]),
                                job=job)
            job = self.get_job(job["id"], wait=30)
        if job["status"] != "succeeded":
            error = job.get("error") or {}
            raise HresError(None, error.get("code") or job["status"], error.get("title") or "The job did not succeed",
                            error.get("detail") or "", job=job)
        item = job["results"][0]
        response = self._request("GET", "/v2/jobs/%s/results/0" % job["id"])
        credits = job.get("credits") or {}
        return Result(
            content=response.content,
            content_type=item.get("content_type") or response.headers.get("Content-Type", ""),
            width=item.get("width"),
            height=item.get("height"),
            credits_charged=credits.get("charged", 0),
            free=bool(credits.get("free")),
            job=job,
        )

    def white_background(self, image=None, **kwargs) -> Result:
        """The product on pure white at the photo's full size (up to 10 MP). 1 credit, JPEG."""
        return self.run("white_background", image, **kwargs)

    def amazon_main_image(self, image=None, *, shadow: bool = False, **kwargs) -> Result:
        """Amazon main image: square, at least 1600 px, product about 85 % on pure white. 2 credits."""
        return self.run("amazon_main_image", image, params={"shadow": True} if shadow else None, **kwargs)

    def scene(self, image=None, *, scene_id: str = "auto", **kwargs) -> Result:
        """The product in a catalogue scene (see :meth:`scenes`) or "auto". 8 credits, 1024 px PNG."""
        return self.run("scene", image, params={"scene_id": scene_id}, **kwargs)

    def scene_text(self, image=None, *, prompt: str, **kwargs) -> Result:
        """The product in a scene you describe (3-240 characters). 8 credits, 1024 px PNG."""
        return self.run("scene_text", image, params={"prompt": prompt}, **kwargs)

    # -- information -----------------------------------------------------

    def account(self) -> dict:
        """Balance and free photos: {"credits": {"balance", "reserved", "free_photos", ...}}."""
        return self._request("GET", "/v2/account").json()

    def operations(self) -> dict:
        """Operations and live prices (GET /v2/operations)."""
        return self._request("GET", "/v2/operations").json()

    def scenes(self) -> dict:
        """The scene catalogue (GET /v2/scenes)."""
        return self._request("GET", "/v2/scenes").json()
