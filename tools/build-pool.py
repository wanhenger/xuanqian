# -*- coding: utf-8 -*-
"""把一批角色大头照生成为「待选区」素材：data/pool.js

用法：python tools/build-pool.py [源目录]
默认源目录 E:\\job\\工具\\大头照模糊，输出的图片以 base64 内嵌，
保证 file:// 直接打开也能被 canvas 导出（外链或相对路径都会污染画布）。

命名规则：取文件名最后一段（按 - 分隔），去掉 .png/.webp 与 -icon 后缀。
"""

import base64
import io
import os
import re
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = sys.argv[1] if len(sys.argv) > 1 else r"E:\job\工具\大头照模糊"
OUT = os.path.join(ROOT, "data", "pool.js")
BG = (244, 238, 227)  # 与卡片底色一致，透明图不会变成黑块
SIDE = 300            # 上限；小图不放大，避免更糊
QUALITY = 92

EXT = {".png", ".webp", ".jpg", ".jpeg", ".bmp", ".gif"}


def clean_name(filename):
    stem = os.path.splitext(os.path.basename(filename))[0]
    stem = re.sub(r"[-_]\s*icon$", "", stem, flags=re.I)
    stem = re.sub(r"^\s*\d+\s*px\s*[-_]\s*", "", stem, flags=re.I)
    stem = stem.replace("角色-头像", "").replace("角色-", "").replace("头像-", "")
    parts = [p for p in re.split(r"[-_]", stem) if p.strip()]
    name = parts[-1].strip() if parts else stem
    name = re.sub(r"\s+", " ", name)
    return name[:12] or "未命名"


def to_square(src_path):
    img = Image.open(src_path)
    img = img.convert("RGBA")
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    img = img.crop((left, top, left + side, top + side))
    if side > SIDE:
        img = img.resize((SIDE, SIDE), Image.LANCZOS)
    flat = Image.new("RGB", img.size, BG)
    flat.paste(img, (0, 0), img)
    buf = io.BytesIO()
    flat.save(buf, "JPEG", quality=QUALITY, optimize=True, progressive=True)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def main():
    if not os.path.isdir(SRC_DIR):
        raise SystemExit("源目录不存在：" + SRC_DIR)
    files = sorted(
        os.path.join(SRC_DIR, f)
        for f in os.listdir(SRC_DIR)
        if os.path.splitext(f)[1].lower() in EXT
    )
    if not files:
        raise SystemExit("源目录里没有图片：" + SRC_DIR)

    items = []
    seen = {}
    for index, path in enumerate(files):
        name = clean_name(os.path.basename(path))
        if name in seen:
            seen[name] += 1
            name = "%s%d" % (name, seen[name])
        else:
            seen[name] = 1
        items.append({
            "id": "pool%02d" % (index + 1),
            "name": name,
            "note": "",
            "src": to_square(path),
        })

    lines = [
        "/* 待选区初始素材（头像已内嵌 base64，离线可用）。",
        " * 由 tools/build-pool.py 从 大头照模糊 文件夹生成，重跑即可覆盖。",
        " * 结构：[ { id, name, note, src } ]，对应页面上「待选区」里未归类的词条。",
        " */",
        "window.XQ_POOL = [",
    ]
    for item in items:
        lines.append("  {")
        lines.append('    "id": %s,' % _q(item["id"]))
        lines.append('    "name": %s,' % _q(item["name"]))
        lines.append('    "note": "",')
        lines.append('    "src": %s' % _q(item["src"]))
        lines.append("  },")
    lines.append("];")
    with open(OUT, "w", encoding="utf-8", newline="\n") as fp:
        fp.write("\n".join(lines) + "\n")

    size = os.path.getsize(OUT)
    print("images: %d" % len(items))
    print("names : %s" % "、".join(i["name"] for i in items))
    print("out   : %s (%.1f KB)" % (OUT, size / 1024.0))


def _q(text):
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"') + '"'


if __name__ == "__main__":
    main()