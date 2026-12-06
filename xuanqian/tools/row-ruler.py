from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
im = Image.open(ROOT / "1.5前属性类象.jpg").convert("RGB")
BANDS = [("wood", 22, 174), ("fire", 174, 326), ("earth", 326, 477), ("metal", 477, 629), ("water", 629, 781)]

for name, y0, y1 in BANDS:
    strip = im.crop((0, y0, im.size[0], y1))
    w, h = strip.size
    canvas = Image.new("RGB", (w, h + 26), (255, 255, 255))
    canvas.paste(strip, (0, 26))
    d = ImageDraw.Draw(canvas)
    for x in range(0, w, 25):
        col = (255, 0, 0) if x % 100 == 0 else (150, 150, 255)
        d.line([(x, 0), (x, 26 + h)], fill=col, width=1)
        if x % 100 == 0:
            d.text((x + 2, 2), str(x), fill=(200, 0, 0))
    canvas.save(ROOT / "tools" / f"_row-{name}.png")
print("ok")
