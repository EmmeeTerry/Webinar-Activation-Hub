#!/usr/bin/env python3
"""Derived cache of public, customer-facing Marketo header artwork only."""
import concurrent.futures, hashlib, io, json, re, urllib.request
from pathlib import Path
from PIL import Image, ImageOps

ROOT=Path(__file__).resolve().parent
DEST=ROOT/"campaign-sequence-images"
MANIFEST=ROOT/"campaign-sequence-image-manifest.json"
REF=ROOT/"campaign-sequence-references.json"
ALLOW=re.compile(r"https://go\.hitachivantara\.com/rs/611-JBK-771/images/[^\s?#]+$")
MAX=8*1024*1024
Image.MAX_IMAGE_PIXELS=24_000_000
DEST.mkdir(exist_ok=True)
urls=sorted({e["banner"] for t in json.loads(REF.read_text())["tracks"] for e in t["steps"] if ALLOW.fullmatch(e.get("banner",""))})
def download(url):
    name=hashlib.sha256(url.encode()).hexdigest()[:20]+".jpg"
    target=DEST/name
    try:
        req=urllib.request.Request(url,headers={"User-Agent":"Hitachi campaign hub public artwork cache/1.0"})
        with urllib.request.urlopen(req,timeout=15) as r:
            if not ALLOW.fullmatch(r.geturl().split("?")[0]):raise ValueError("unexpected redirect")
            data=r.read(MAX+1)
            if len(data)>MAX:raise ValueError("image too large")
        with Image.open(io.BytesIO(data)) as src:
            src.load()
            im=ImageOps.exif_transpose(src).convert("RGB")
            im.thumbnail((960,600))
            buf=io.BytesIO();im.save(buf,format="JPEG",quality=87,optimize=True)
            value=buf.getvalue()
            if not target.exists() or target.read_bytes()!=value:
                tmp=target.with_suffix(".tmp");tmp.write_bytes(value);tmp.replace(target)
        return url,f"campaign-sequence-images/{name}",True
    except Exception as e:
        print(f"Artwork unavailable ({type(e).__name__}): {name}")
        # Retain the last good thumbnail if a public source temporarily fails.
        return url,f"campaign-sequence-images/{name}" if target.exists() else "",False
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    rows=list(pool.map(download,urls))
images={url:path for url,path,_ in rows if path}
MANIFEST.write_text(json.dumps({"version":1,"images":images},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(f"{len(images)}/{len(urls)} public banner URLs cached; {sum(ok for _,_,ok in rows)} refreshed")
if urls and not images:raise SystemExit("No public artwork was accessible; do not publish an empty cache")
