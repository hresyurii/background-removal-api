"""Put every photo of a folder on pure white. Usage: HRES_API_KEY=... python batch_white.py in_dir out_dir"""
import pathlib
import sys

from hres import Client, HresError

source, target = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
target.mkdir(parents=True, exist_ok=True)
client = Client()
for photo in sorted(source.iterdir()):
    if photo.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp"):
        continue
    out = target / (photo.stem + "-white.jpg")
    if out.exists():
        continue  # already done: a second run costs nothing
    try:
        client.white_background(photo).save(out)
        print("ok", out)
    except HresError as error:
        print("failed", photo.name, error.code, error.title)
        if error.status in (402, 403):
            break
