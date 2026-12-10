#!/bin/sh
# HRES with plain curl. export HRES_API_KEY=hres_...  (https://api.hresyurii.com/keys)
# 1) remove.bg-compatible call: transparent PNG
curl -sS -H "X-Api-Key: $HRES_API_KEY" -F image_file=@photo.jpg -F size=auto \
  https://api.hresyurii.com/v1.0/removebg -o no-bg.png
# 2) v2: product on pure white; wait up to 60 s for the job
curl -sS -H "X-Api-Key: $HRES_API_KEY" -F op=white_background -F image=@photo.jpg \
  "https://api.hresyurii.com/v2/jobs?wait=60"
# 3) balance
curl -sS -H "X-Api-Key: $HRES_API_KEY" https://api.hresyurii.com/v1.0/account
