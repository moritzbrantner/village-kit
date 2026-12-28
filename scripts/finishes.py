"""Bake the kit's finishes from CC0 photographs (ambientCG and Poly Haven): colour, normal and occlusion-roughness-metal at 1024.

    python3 -I scripts/finishes.py .kit/finishes [name ...]        # needs Pillow and numpy

`tone` moves the average colour to a linear RGB and keeps the differences. `calm` below 1 takes some of the differences out.
`turn` lays the grain of wood along U, which is how every beam and board of the kit is mapped.
Paint and cloth are baked nearly white, because the kit colours them corner by corner.
"""
import hashlib, io, json, pathlib, sys, urllib.request, zipfile
import numpy as np
from PIL import Image

F = {
    # name: (photograph, options)
    "Lime plaster": ("PaintedPlaster017", dict(tone=(.66, .58, .44), calm=.9)),
    "Lime plaster worn": ("ph:rough_plaster_broken", dict(tone=(.44, .35, .24), calm=.9)),
    "Oak": ("ph:rough_wood", dict(tone=(.135, .092, .062), turn=1, rough=1.05)),
    "Sawn oak": ("Wood063", dict(tone=(.26, .165, .09), rough=1.1)),
    "Tarred pine": ("ph:rough_wood", dict(tone=(.115, .062, .034), turn=1, rough=.95)),
    "Rubble": ("Bricks102", dict(tone=(.30, .25, .175), calm=.95)),
    "Fieldstone": ("ph:stone_wall", dict(tone=(.235, .22, .19), calm=.9)),
    "Dressed stone": ("Concrete036", dict(tone=(.40, .35, .27), calm=.9)),
    "Brick": ("Bricks085", dict(tone=(.30, .125, .078), calm=.9)),
    "Brick worn": ("Bricks097", dict(tone=(.24, .125, .085), calm=.9)),
    "Thatch": ("ThatchedRoof001A", dict(tone=(.29, .205, .105), calm=1.1)),
    "Thatch worn": ("ThatchedRoof001B", dict(tone=(.15, .118, .078), calm=1.1)),
    "Clay": ("ph:clay_plaster", dict(tone=(.36, .125, .062), calm=1.2, rough=.95)),
    "Slate": ("Concrete024", dict(tone=(.125, .135, .14), calm=1.1, rough=.85)),
    "Stone slate": ("Concrete036", dict(tone=(.20, .175, .13), calm=1.2)),
    "Turf": ("Ground037", dict(tone=(.105, .115, .045), calm=1)),
    "Iron": ("Metal046B", dict(tone=(.05, .05, .052), rough=1.2)),
    "Paint": ("PaintedWood009C", dict(tone=(.72, .72, .70), calm=.7)),
    "Linen": ("ph:rough_linen", dict(tone=(.74, .73, .70), calm=.6)),
}
SIZE = 1024
AGENT = {"User-Agent": "asset-kit"}
cache = pathlib.Path(".kit/photographs")
get = lambda url: urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=180).read()

def kept(name, url):
    cache.mkdir(parents=True, exist_ok=True)
    path = cache / name
    if not path.exists():
        path.write_bytes(get(url))
    return path.read_bytes()

def pixels(data):
    image = Image.open(io.BytesIO(data))
    if image.mode.startswith("I"):
        image = Image.fromarray((np.asarray(image, np.float32) / 257).astype(np.uint8))
    return np.asarray(image.convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)).astype(np.float32) / 255

def photograph(name):
    """Colour, normal and occlusion-roughness-metal of one photographed surface, and the hash of what was fetched."""
    if name.startswith("ph:"):
        name = name[3:]
        files = json.loads(kept(f"{name}.json", f"https://api.polyhaven.com/files/{name}"))
        take = lambda *kinds: next(kept(f"{name}-{k}.jpg", files[k]["2k"]["jpg"]["url"]) for k in kinds if k in files)
        colour, normal, arm = take("Diffuse", "diffuse"), take("nor_gl"), take("arm", "ARM")
        return pixels(colour), pixels(normal), pixels(arm), hashlib.sha256(colour + normal + arm).hexdigest()
    data = kept(f"{name}.zip", f"https://ambientcg.com/get?file={name}_1K-JPG.zip")
    archive, maps = zipfile.ZipFile(io.BytesIO(data)), {}
    for entry in archive.namelist():
        for kind in ("Color", "NormalGL", "Roughness", "Metalness", "AmbientOcclusion"):
            if entry.endswith(f"_{kind}.jpg"):
                maps[kind] = pixels(archive.read(entry))
    one = np.ones((SIZE, SIZE), np.float32)
    pick = lambda kind, other: maps[kind][..., 0] if kind in maps else one * other
    return maps["Color"], maps["NormalGL"], np.stack([pick("AmbientOcclusion", 1), pick("Roughness", .8), pick("Metalness", 0)], -1), hashlib.sha256(data).hexdigest()

def bake(source, options):
    colour, normal, orm, digest = photograph(source)
    if options.get("turn"):
        colour, normal, orm = (np.rot90(m).copy() for m in (colour, normal, orm))
        # The picture turned a quarter to the left, and so do the slopes in it.
        x, y = normal[..., 0].copy(), normal[..., 1].copy()
        normal[..., 0], normal[..., 1] = 1 - y, x
    colour = colour ** 2.2
    mean = colour.mean((0, 1))
    tone = np.array(options["tone"], np.float32)
    colour = tone * (np.clip(colour / mean, 1e-4, None) ** options.get("calm", 1))
    colour *= tone / colour.mean((0, 1))
    orm[..., 1] = np.clip(orm[..., 1] * options.get("rough", 1), .04, 1)
    return np.clip(colour, 0, 1) ** (1 / 2.2), normal, orm, digest

def save(values, path, quality):
    Image.fromarray((np.clip(values, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=quality, subsampling=0, optimize=True)

out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
only = set(sys.argv[2:])
index = []
for name, (source, options) in F.items():
    slug = name.lower().replace(" ", "-")
    if not only or slug in only or not (out / f"{slug}-orm.jpg").exists():
        colour, normal, orm, digest = bake(source, options)
        save(colour, out / f"{slug}-color.jpg", 84)
        save(normal, out / f"{slug}-normal.jpg", 86)
        save(orm, out / f"{slug}-orm.jpg", 80)
        (out / f"{slug}.sha").write_text(digest)
    index.append({"name": name, "slug": slug, "photograph": source.replace("ph:", ""), "by": "Poly Haven" if source.startswith("ph:") else "ambientCG", "sha256": (out / f"{slug}.sha").read_text()})
(out / "finishes.json").write_text(json.dumps(index, indent=1))
print(len(index), "finishes")
