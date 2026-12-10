"""Drop-in replacement for the ``removebg`` package (RemoveBg class), pointed at the HRES API.

Change one line and your key::

    from removebg import RemoveBg   ->   from hres import RemoveBg

Method names, parameters and defaults match. As in remove.bg, ``size`` defaults to "regular"
(0.25 MP); HRES charges 1 credit at any size, so pass ``size="auto"`` for full resolution.
"""

from __future__ import annotations

import logging
from typing import Optional

import requests

from .client import API_URL, USER_AGENT

API_ENDPOINT = API_URL + "/v1.0/removebg"

_logger = logging.getLogger("hres")


class RemoveBg(object):
    DEFAULT_TIMEOUT = 120  # seconds: requests of a key wait in a queue for up to 60 s

    def __init__(self, api_key, error_log_file=None, timeout: Optional[float] = None,
                 session: Optional[requests.Session] = None):
        self._api_key = api_key
        self._timeout = self.DEFAULT_TIMEOUT if timeout is None else timeout
        self._session = session or requests.Session()
        if error_log_file:
            handler = logging.FileHandler(error_log_file, delay=True)
            handler.setLevel(logging.ERROR)
            _logger.addHandler(handler)

    def remove_background_from_img_file(self, img_file_path, size="regular", type="auto", type_level="none",
                                        format="auto", roi="0 0 100% 100%", crop=None, scale="original",
                                        position="original", channels="rgba", shadow=False, semitransparency=True,
                                        bg=None, bg_type=None, new_file_name="no-bg.png", return_bytes=False):
        data = self._fields(size, type, type_level, format, roi, crop, scale, position, channels, shadow,
                            semitransparency)
        with open(img_file_path, "rb") as img_file:
            return self._send({"image_file": img_file}, data, bg, bg_type, new_file_name, return_bytes)

    def remove_background_from_img_url(self, img_url, size="regular", type="auto", type_level="none",
                                       format="auto", roi="0 0 100% 100%", crop=None, scale="original",
                                       position="original", channels="rgba", shadow=False, semitransparency=True,
                                       bg=None, bg_type=None, new_file_name="no-bg.png", return_bytes=False):
        data = self._fields(size, type, type_level, format, roi, crop, scale, position, channels, shadow,
                            semitransparency)
        data["image_url"] = img_url
        return self._send({}, data, bg, bg_type, new_file_name, return_bytes)

    def remove_background_from_base64_img(self, base64_img, size="regular", type="auto", type_level="none",
                                          format="auto", roi="0 0 100% 100%", crop=None, scale="original",
                                          position="original", channels="rgba", shadow=False,
                                          semitransparency=True, bg=None, bg_type=None,
                                          new_file_name="no-bg.png", return_bytes=False):
        data = self._fields(size, type, type_level, format, roi, crop, scale, position, channels, shadow,
                            semitransparency)
        data["image_file_b64"] = base64_img
        return self._send({}, data, bg, bg_type, new_file_name, return_bytes)

    @staticmethod
    def _fields(size, type, type_level, format, roi, crop, scale, position, channels, shadow, semitransparency):
        data = {"size": size}
        # only values that differ from the remove.bg defaults are sent
        for name, value, default in (("type", type, "auto"), ("type_level", type_level, "none"),
                                     ("format", format, "auto"), ("roi", roi, "0 0 100% 100%"),
                                     ("scale", scale, "original"), ("position", position, "original"),
                                     ("channels", channels, "rgba")):
            if value is not None and value != default:
                data[name] = value
        if crop:
            data["crop"] = "true"
            if crop is not True:
                data["crop_margin"] = crop
        if shadow:
            data["add_shadow"] = "true"  # accepted; HRES draws no shadow
        if not semitransparency:
            data["semitransparency"] = "false"
        return data

    def _send(self, files, data, bg, bg_type, new_file_name, return_bytes):
        if not return_bytes and not new_file_name:
            raise ValueError("Either provide new_file_name or set return_bytes=True")
        background = None
        try:
            if bg_type == "path" and bg:
                background = open(bg, "rb")
                files["bg_image_file"] = background
            elif bg_type == "color" and bg:
                data["bg_color"] = bg
            elif bg_type == "url" and bg:
                data["bg_image_url"] = bg
            response = self._session.post(API_ENDPOINT, data=data, files=files or None, timeout=self._timeout,
                                          headers={"X-Api-Key": self._api_key, "User-Agent": USER_AGENT})
        finally:
            if background:
                background.close()
        if not response.ok:
            _logger.error("Unable to save %s: HTTP %s %s", new_file_name, response.status_code, response.text[:500])
            response.raise_for_status()
        if new_file_name:
            with open(new_file_name, "wb") as out:
                out.write(response.content)
        if return_bytes:
            return response.content
        return None
