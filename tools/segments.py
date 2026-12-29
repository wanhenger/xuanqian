"""按列密度谷值自动切分五行人物，输出对照图 tools/_segments.png，供肉眼核对。"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
im = Image.open(ROOT / "1.5前属性类象.jpg").convert("RGB")
BANDS = [("木", 22, 174, 4), ("火", 174, 326, 6), ("土", 326, 477, 5), ("金", 477, 629, 4), ("水", 629, 781, 3)]
WHITE = 246
X0, X1 = 200, 1200


def white(p):
    return p[0] > WHITE and p[1] > WHITE and p[2] > WHITE


def density(im, y0, y1):
    px = im.load()
    out = []
    for x in range(X0, X1):
        n = sum(0 if white(px[x, y]) else 1 for y in range(y0 + 6, y1 - 6))
        out.append(n)
    return out


def smooth(a, k=7):
    h = k // 2
    return [sum(a[max(0, i - h):min(len(a), i + h + 1)]) / len(a[max(0, i - h):min(len(a), i + h + 1)]) for i in range(len(a))]


def valleys(d, n):
    cand = []
    for i in range(2, len(d) - 2):
        if d[i] <= d[i - 1] and d[i] <= d[i + 1]:
            l = max(d[max(0, i - 60):i] or [0])
            r = max(d[i:i + 60] or [0])
            if l == 0 or r == 0:
                continue
            cand.append((min(l, r) - d[i], i))
    cand.sort(reverse=True)
    picked = []
    for p, i in cand:
        if all(abs(i - j) > 40 for _, j in picked):
            picked.append((p, i))
        if len(picked) == n - 1:
            break
    return sorted(i for _, i in picked)


canvas = Image.new("RGB", (X1 - 0, im.size[1]), (255, 255, 255))
canvas.paste(im, (0, 0))
draw = ImageDraw.Draw(canvas)
for name, y0, y1, n in BANDS:
    d = smooth(density(im, y0, y1))
    cuts = [i + X0 for i in valleys(d, n)]
    print(name, "n=", n, "cuts", cuts)
    for c in cuts:
        draw.line([(c, y0), (c, y1)], fill=(255, 0, 255), width=2)
canvas.save(ROOT / "tools" / "_segments.png")
