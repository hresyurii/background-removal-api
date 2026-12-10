# hres — HRES API client for Python

Background removal, white-background product photos and AI scenes with the [HRES API](https://api.hresyurii.com).
**Compatible with the remove.bg API** (HRES is not affiliated with remove.bg).

```bash
pip install "git+https://github.com/hresyurii/background-removal-api.git#subdirectory=python"
```

API key (50 free test photos with the first key): <https://api.hresyurii.com/keys?src=dev-pypi&n=1>.
1,000 credits = $10; background removal or white background is 1 credit, a scene is 8.

## Use

```python
from hres import Client, HresError

client = Client("hres_...")  # or set HRES_API_KEY

result = client.remove_background("photo.jpg", bg_color="white", crop=True)  # path, bytes, file object or URL
result.save("out.png")
print(result.width, result.height, result.credits_charged)

client.white_background("photo.jpg").save("white.jpg")
client.amazon_main_image("photo.jpg").save("main.jpg")      # 2 credits
client.scene("photo.jpg", scene_id="auto").save("scene.png")  # 8 credits
client.scene_text("photo.jpg", prompt="on a wooden table by a window").save("scene2.png")
print(client.account()["credits"]["balance"])

try:
    client.remove_background("broken.jpg")
except HresError as error:
    print(error.status, error.code, error.title)  # errors are never charged
```

Any other operation of the [v2 API](https://api.hresyurii.com/v2/docs): `client.run("upscale_4k", "photo.jpg")`.

## Coming from the `removebg` package

Change one line and the key:

```python
from hres import RemoveBg  # was: from removebg import RemoveBg

rmbg = RemoveBg("hres_...", "error.log")
rmbg.remove_background_from_img_file("photo.jpg", size="auto")
```

Same method names, parameters and defaults. The default `size="regular"` gives 0.25 MP as before; every size
costs the same 1 credit, so pass `size="auto"` for full resolution. Shadow options are accepted but no shadow is drawn.

## Command line

```bash
export HRES_API_KEY=hres_...
hres photo.jpg                    # photo-no-bg.png
hres white *.jpg --output-directory out
hres scene photo.jpg --prompt "on a marble shelf"
hres account
```

MIT licence. Source, other languages and the MCP server: <https://github.com/hresyurii/background-removal-api>
