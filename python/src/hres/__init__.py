"""HRES API: background removal, white backgrounds and AI scenes for product photos.

Compatible with the remove.bg API. https://api.hresyurii.com
"""

from ._version import __version__
from .client import API_URL, Client, HresError, Result
from .compat import RemoveBg

__all__ = ["Client", "HresError", "Result", "RemoveBg", "API_URL", "__version__"]
