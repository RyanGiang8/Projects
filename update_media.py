#!/usr/bin/env python3
"""
Scans Media/<Category> folders, compresses any oversized photos with sips,
then regenerates BOTH photography surfaces to match exactly what's on disk:

  * photography-galleries.html — the photosByCategory/tabs block
    (categorised masonry galleries)
  * assets/gallery/ + photography.html — web-sized thumbnails and the
    list of photos (PHOTOS block) that the walk-through gallery hangs on
    its walls. A new category gets its own side hall automatically.

Usage:
    python3 update_media.py

To add a photo:    drop the file into Media/<Category>/, then run this script.
To remove a photo: delete the file from Media/<Category>/, then run this script.
To caption a photo: add a line for it in Media/captions.json (file name without
                    ".jpg": one plain sentence saying what is in the picture).
To add a category: create a new Media/<NewFolder>/ directory with photos in it,
                    then run this script (it's appended to the end of the tabs).
"""

import html as htm
import json
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).parent
GALLERIES = ROOT / "photography-galleries.html"
LANDING = ROOT / "photography.html"
THUMB_DIR = ROOT / "assets" / "gallery"
# WebP at 1200px is visibly sharper than the old 800px JPEG for only ~18%
# more bytes, and the 3D gallery loads textures lazily so the extra weight
# is spread across the scroll rather than the first paint.
THUMB_MAX = 1200
THUMB_QUALITY = 70
# A phone never shows a picture on the wall larger than this, so it gets its own
# set: half the download and half the graphics memory.
SMALL_DIR = THUMB_DIR / "s"
SMALL_MAX = 860
HAVE_CWEBP = shutil.which("cwebp") is not None
THUMB_EXT = ".webp" if HAVE_CWEBP else ".jpg"
MEDIA_DIR = ROOT / "Media"
SITEMAP = ROOT / "sitemap.xml"
SITE = "https://ryangiang.com"
# what each photo shows, in words: search engines, screen readers and the page itself all read it
CAPTIONS = MEDIA_DIR / "captions.json"

IMAGE_EXTS = {".jpg", ".jpeg", ".png"}
SKIP_DIRS = {"Video", "Projects"}  # not photography categories (raw video, project-card screenshots)
MAX_DIMENSION = 2000
JPEG_QUALITY = 80

# Preferred tab order for known categories; anything new is appended
# alphabetically after these.
PREFERRED_ORDER = [
    "Automotive", "Landscape", "Portrait", "Street", "Astrophotography", "Corporate"
]


def sips_dimensions(path: Path):
    out = subprocess.run(
        ["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
        capture_output=True, text=True
    ).stdout
    width = height = 0
    for line in out.splitlines():
        if "pixelWidth" in line:
            width = int(line.split(":")[1].strip())
        elif "pixelHeight" in line:
            height = int(line.split(":")[1].strip())
    return width, height


def compress_if_needed(path: Path):
    width, height = sips_dimensions(path)
    if max(width, height) <= MAX_DIMENSION:
        return False
    before = path.stat().st_size
    subprocess.run(
        ["sips", "-Z", str(MAX_DIMENSION), "-s", "formatOptions", str(JPEG_QUALITY), str(path)],
        capture_output=True
    )
    after = path.stat().st_size
    print(f"  compressed {path.relative_to(ROOT)}: {before/1024:.0f}KB -> {after/1024:.0f}KB")
    return True


def discover_categories():
    categories = []
    for d in sorted(MEDIA_DIR.iterdir()):
        if not d.is_dir() or d.name in SKIP_DIRS:
            continue
        files = sorted(
            f.name for f in d.iterdir()
            if f.is_file() and f.suffix.lower() in IMAGE_EXTS
        )
        if files:
            categories.append((d.name, files))

    def sort_key(item):
        folder = item[0]
        if folder in PREFERRED_ORDER:
            return (0, PREFERRED_ORDER.index(folder))
        return (1, folder.lower())

    categories.sort(key=sort_key)
    return categories


def render_block(categories):
    lines = []
    lines.append("/* AUTO-GENERATED:START — do not hand-edit; run `python3 update_media.py` instead */")
    lines.append("const photosByCategory = {")
    for i, (folder, files) in enumerate(categories):
        key = folder.lower()
        file_list = ",".join(f"'{f}'" for f in files)
        comma = "," if i < len(categories) - 1 else ""
        lines.append(f"  {key}: buildCategory('{folder}', [{file_list}]){comma}")
    lines.append("};")
    lines.append("")
    lines.append("const tabs = [")
    for i, (folder, _files) in enumerate(categories):
        key = folder.lower()
        comma = "," if i < len(categories) - 1 else ""
        lines.append(f"  {{ id:'{key}', label:'{folder}' }}{comma}")
    lines.append("];")
    lines.append("/* AUTO-GENERATED:END */")
    return "\n".join(lines)


def make_thumb(src: Path, thumb: Path, longest: int = THUMB_MAX):
    """Downscale src to `longest` on its long edge and encode it.

    sips can't write WebP, so it resizes into a high-quality temporary JPEG
    and cwebp does the encoding. Without cwebp installed we fall back to a
    plain JPEG thumbnail so the script still runs anywhere.
    """
    if not HAVE_CWEBP:
        subprocess.run(
            ["sips", "-Z", str(longest), "-s", "format", "jpeg",
             "-s", "formatOptions", str(THUMB_QUALITY), str(src), "--out", str(thumb)],
            capture_output=True
        )
        return

    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tf:
        tmp = Path(tf.name)
    try:
        subprocess.run(
            ["sips", "-Z", str(longest), "-s", "format", "jpeg",
             "-s", "formatOptions", "92", str(src), "--out", str(tmp)],
            capture_output=True
        )
        subprocess.run(
            ["cwebp", "-quiet", "-q", str(THUMB_QUALITY), "-metadata", "none",
             str(tmp), "-o", str(thumb)],
            capture_output=True
        )
    finally:
        tmp.unlink(missing_ok=True)


def sync_thumbnails(categories):
    """Mirror Media/ into assets/gallery/ as small web-sized WebP files.

    The 3D gallery uploads every image as a WebGL texture, so it needs
    small files — full-resolution originals would blow out VRAM and
    bandwidth. Thumbnails are generated on demand and stale ones pruned.
    """
    SMALL_DIR.mkdir(parents=True, exist_ok=True)
    expected = {}
    for folder, files in categories:
        for f in files:
            src = MEDIA_DIR / folder / f
            thumb = THUMB_DIR / (Path(f).stem + THUMB_EXT)
            expected[thumb.name] = (src, folder)

    made = 0
    for name, (src, _folder) in expected.items():
        for thumb, longest in ((THUMB_DIR / name, THUMB_MAX), (SMALL_DIR / name, SMALL_MAX)):
            if thumb.exists() and thumb.stat().st_mtime >= src.stat().st_mtime:
                continue
            make_thumb(src, thumb, longest)
            made += 1

    removed = 0
    for existing in [f for d in (THUMB_DIR, SMALL_DIR) for ext in ("*.jpg", "*.webp") for f in d.glob(ext)]:
        if existing.name not in expected:
            existing.unlink()
            removed += 1

    print(f"Thumbnails: {made} generated, {removed} pruned, {len(expected)} total.")
    return expected


# The large picture outside each hall. Any upright photo works; categories
# not listed here use their first upright one.
COVERS = {
    "Automotive": "ryan-giang-automotive-ottawa-12",
    "Landscape": "ryan-giang-landscape-ottawa-01",
    "Portrait": "ryan-giang-portrait-ottawa-01",
    "Street": "ryan-giang-street-ottawa-04",
    "Astrophotography": "ryan-giang-astrophotography-ottawa-03",
    "Corporate": "ryan-giang-corporate-ottawa-08",
}


def render_photo_list(categories, captions):
    """The photos as plain HTML, one section per category.

    This is both the simple list view (and what search engines read) and the
    source the walk-through gallery builds its halls from.
    """
    out = ["<!-- PHOTOS:START — do not hand-edit; run `python3 update_media.py` instead -->"]
    for folder, files in categories:
        key = re.sub(r"[^a-z0-9]+", "-", folder.lower()).strip("-")
        sizes = {f: sips_dimensions(MEDIA_DIR / folder / f) for f in files}
        cover = next((f for f in files if Path(f).stem == COVERS.get(folder)), None) \
            or next((f for f in files if sizes[f][1] > sizes[f][0]), files[0])
        out.append(f'<section data-id="{key}" data-cover="{files.index(cover)}">')
        out.append(f"  <h2>{folder}</h2>")
        out.append('  <div class="sheet">')
        for f in files:
            w, h = sizes[f]
            name = quote(Path(f).stem + THUMB_EXT)
            say = htm.escape(captions[(folder, f)])
            wide = lambda m: round(w * min(1, m / max(w, h)))
            out.append(
                f'    <a href="/Media/{quote(folder)}/{quote(f)}"><img src="/assets/gallery/{name}" '
                f'srcset="/assets/gallery/s/{name} {wide(SMALL_MAX)}w, /assets/gallery/{name} {wide(THUMB_MAX)}w" sizes="(max-width:540px) 90vw, (max-width:1000px) 45vw, 420px" '
                f'width="{w}" height="{h}" loading="lazy" decoding="async" alt="{say}"><span aria-hidden="true">{say}</span></a>'
            )
        out.append("  </div>")
        out.append("</section>")
    out.append("<!-- PHOTOS:END -->")
    return "\n".join(out)


def load_captions(categories):
    """One caption per photo. A photo without one still gets a plain line, and you are told."""
    known = json.loads(CAPTIONS.read_text()) if CAPTIONS.exists() else {}
    out, missing = {}, []
    for folder, files in categories:
        for i, f in enumerate(files):
            stem = Path(f).stem
            if not known.get(stem):
                missing.append(stem)
            out[(folder, f)] = known.get(stem) or f"{folder} photography by Ryan Giang, {i + 1} of {len(files)}"
    if missing:
        print(f"No caption yet for {len(missing)} photo(s); add them to Media/captions.json:")
        for m in missing:
            print(f"  {m}")
    return out


def render_photo_data(categories, captions):
    """The same captions as structured data, for image search."""
    who = {"@type": "Person", "name": "Ryan Giang", "url": SITE + "/"}
    shots = [
        {"@type": "ImageObject", "contentUrl": f"{SITE}/Media/{quote(folder)}/{quote(f)}",
         "caption": captions[(folder, f)], "genre": folder, "creator": who,
         "creditText": "Ryan Giang", "copyrightNotice": "\u00a9 Ryan Giang"}
        for folder, files in categories for f in files
    ]
    data = {"@context": "https://schema.org", "@type": "ImageGallery", "name": "Photography by Ryan Giang",
            "url": SITE + "/photography", "author": who, "image": shots}
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'<!-- PHOTO-DATA:START (from Media/captions.json) -->\n<script type="application/ld+json">{text}</script>\n<!-- PHOTO-DATA:END -->'


def update_sitemap(categories):
    """List every photo under the photography page, so image search finds them all."""
    xml = SITEMAP.read_text()
    images = "".join(f"\n    <image:image><image:loc>{SITE}/Media/{quote(folder)}/{quote(f)}</image:loc></image:image>"
                     for folder, files in categories for f in files)
    entry = re.search(rf"  <url>\s*<loc>{re.escape(SITE)}/photography</loc>.*?</url>", xml, re.DOTALL)
    if not entry:
        sys.exit("Could not find the photography page in sitemap.xml")
    old = entry.group(0)
    new = re.sub(r"\n    <image:image>.*?</image:image>", "", old, flags=re.DOTALL)
    new = new.replace("\n  </url>", images + "\n  </url>")
    if new == old:
        return
    new = re.sub(r"<lastmod>.*?</lastmod>", f"<lastmod>{date.today()}</lastmod>", new)
    xml = xml.replace(old, new)
    if "xmlns:image" not in xml:
        xml = xml.replace("<urlset ", '<urlset xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" ', 1)
    SITEMAP.write_text(xml)
    print("sitemap.xml updated (photos).")


def replace_block(path: Path, pattern: re.Pattern, new_text: str, label: str):
    html = path.read_text()
    if not pattern.search(html):
        sys.exit(f"Could not find {label} markers in {path.name}")
    path.write_text(pattern.sub(lambda _m: new_text, html, count=1))
    print(f"{path.name} updated ({label}).")


def main():
    if not MEDIA_DIR.is_dir():
        sys.exit(f"Media directory not found at {MEDIA_DIR}")

    print("Checking for oversized images...")
    compressed_count = 0
    for d in sorted(MEDIA_DIR.iterdir()):
        if not d.is_dir() or d.name in SKIP_DIRS:
            continue
        for f in sorted(d.iterdir()):
            if f.is_file() and f.suffix.lower() in IMAGE_EXTS:
                if compress_if_needed(f):
                    compressed_count += 1
    print(f"Compressed {compressed_count} image(s).\n")

    categories = discover_categories()
    print("Categories found:")
    for folder, files in categories:
        print(f"  {folder}: {len(files)} photo(s)")

    print()
    replace_block(
        GALLERIES,
        re.compile(r"/\* AUTO-GENERATED:START.*?AUTO-GENERATED:END \*/", re.DOTALL),
        render_block(categories),
        "AUTO-GENERATED",
    )

    sync_thumbnails(categories)
    captions = load_captions(categories)
    replace_block(
        LANDING,
        re.compile(r"<!-- PHOTOS:START.*?PHOTOS:END -->", re.DOTALL),
        render_photo_list(categories, captions),
        "PHOTOS",
    )
    replace_block(
        LANDING,
        re.compile(r"<!-- PHOTO-DATA:START.*?PHOTO-DATA:END -->", re.DOTALL),
        render_photo_data(categories, captions),
        "PHOTO-DATA",
    )
    update_sitemap(categories)


if __name__ == "__main__":
    main()
