"""把 1.5前属性类象.jpg 切成 22 个头像，生成：
  assets/personas/*.jpg      单张图（留档，可自行替换）
  data/personas.js           base64 内嵌小图 + 默认牌面数据
切分依据：列密度谷值（见 tools/segments.py 的对照图 tools/_segments.png）。
用法：python tools/cut-chart.py
"""
import base64
import io
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "1.5前属性类象.jpg"
OUT = ROOT / "assets" / "personas"
OUT.mkdir(parents=True, exist_ok=True)

WHITE = 246
# 行带 y 区间 + 已核对的人与人之间的切线 x
ROWS = [
    ("木", 22, 174, [316, 475, 627]),
    ("火", 174, 326, [332, 464, 621, 772, 923]),
    ("土", 326, 477, [322, 474, 614, 780]),
    ("金", 477, 629, [313, 475, 628]),
    ("水", 629, 781, [322, 471]),
]
SLUG = {"木": "wood", "火": "fire", "土": "earth", "金": "metal", "水": "water"}
LABEL = {"木": "木象", "火": "火象", "土": "土象", "金": "金象", "水": "水象"}
COLOR = {"木": "#3fbf5e", "火": "#f0474b", "土": "#f08a0c", "金": "#9a9aa6", "水": "#4b48dd"}
# 五行气性说明：写在每一行顶部，换游戏系列时也沿用这套语义
NOTE = {
    "木": "生发：能量向外、向上、舒展",
    "火": "发散：能量剧烈、炽热、刺眼、无序",
    "土": "沉降容纳：承载、厚重、包容、务实",
    "金": "收敛：能量向内、凝聚、锋利、肃杀",
    "水": "向下：隐蔽、顺流、低洼、无形",
}
SERIES = {
    "id": "yihuan15",
    "name": "异环 1.5",
    "note": "异环 1.5 角色按五行气性归类：木生发、火发散、土沉降容纳、金收敛、水向下。",
}
LEFT_MIN, RIGHT_MAX = 200, 1195


def white(p):
    return p[0] > WHITE and p[1] > WHITE and p[2] > WHITE


def segments(px, y0, y1, cuts):
    """返回每段左右边界，自动裁掉整行两端的空白"""
    dens = []
    for x in range(LEFT_MIN, RIGHT_MAX):
        n = sum(0 if white(px[x, y]) else 1 for y in range(y0 + 6, y1 - 6))
        dens.append((x, n))
    filled = [x for x, n in dens if n > 1]
    if not filled:
        return []
    left, right = filled[0], filled[-1]
    edges = [left] + cuts + [right]
    return [(edges[i], edges[i + 1]) for i in range(len(edges) - 1)]


def head_top(px, x0, x1, y0, y1):
    for y in range(y0 + 4, y1):
        run = 0
        for x in range(x0, x1):
            if not white(px[x, y]):
                run += 1
                if run >= 4:
                    return y
            else:
                run = 0
    return y0 + 10


def main():
    im = Image.open(SRC).convert("RGB")
    px = im.load()
    rows, tiles = [], []
    for element, y0, y1, cuts in ROWS:
        entries = []
        for idx, (x0, x1) in enumerate(segments(px, y0, y1, cuts), 1):
            w = x1 - x0
            side = max(96, min(176, int(w * 0.95)))
            top = head_top(px, x0, x1, y0, y1)
            cx = (x0 + x1) // 2
            bx0 = cx - side // 2
            by0 = max(y0 - 2, top - 10)
            box = Image.new("RGB", (side, side), (255, 255, 255))
            src = im.crop((max(0, bx0), by0, min(im.size[0], bx0 + side), min(im.size[1], by0 + side)))
            box.paste(src, (0, 0))
            sq = box.resize((360, 360), Image.LANCZOS)
            fn = OUT / f"{SLUG[element]}-{idx:02d}.jpg"
            sq.save(fn, quality=90, optimize=True)
            small = sq.resize((180, 180), Image.LANCZOS)
            buf = io.BytesIO()
            small.save(buf, format="JPEG", quality=82, optimize=True)
            entries.append({
                "id": f"{SLUG[element]}-{idx}",
                "name": f"{LABEL[element]} · {idx}",
                "note": "",
                "src": "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode(),
            })
            tiles.append((element, idx, small))
            print(element, idx, "x", x0, x1, "w", w, "side", side, "top", top)
        rows.append({"key": element, "label": LABEL[element], "color": COLOR[element],
                     "note": NOTE[element], "entries": entries})

    payload = ("/* 五行类象板默认数据（头像已内嵌 base64，离线可用）。\n"
               " * 由 tools/cut-chart.py 从 1.5前属性类象.jpg 切图生成，重跑即可覆盖。\n"
               " * 结构：{ boards: [ { id, name, note, rows: [ { key, label, color, note, entries } ] } ] }\n"
               " * 页面内的编辑只写入 localStorage，不改动本文件。\n"
               " */\nwindow.XQ_PERSONAS = "
               + json.dumps({"boards": [dict(SERIES, rows=rows)]}, ensure_ascii=False, indent=1) + ";\n")
    (ROOT / "data" / "personas.js").write_text(payload, encoding="utf-8")

    cols = 6
    rn = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * 190, rn * 200), (233, 233, 233))
    for i, (e, idx, t) in enumerate(tiles):
        r, c = divmod(i, cols)
        sheet.paste(t, (c * 190 + 5, r * 200 + 5))
    sheet.save(ROOT / "tools" / "_contact.png")
    print("total", len(tiles), (ROOT / "data" / "personas.js").stat().st_size, "bytes")


if __name__ == "__main__":
    main()
