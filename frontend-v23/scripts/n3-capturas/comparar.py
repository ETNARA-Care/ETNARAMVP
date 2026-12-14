"""N3 · compara píxel a píxel las capturas de los portales existentes entre la build de main y la de N3."""
import sys
from pathlib import Path
from PIL import Image, ImageChops

a_dir, b_dir = Path(sys.argv[1]), Path(sys.argv[2])
for a in sorted(a_dir.glob("*_R*.png")):
    b = b_dir / a.name
    ia, ib = Image.open(a).convert("RGB"), Image.open(b).convert("RGB")
    if ia.size != ib.size:
        print(f"{a.name}: tamaño distinto {ia.size} vs {ib.size}")
        continue
    diff = ImageChops.difference(ia, ib)
    box = diff.getbbox()
    if box is None:
        print(f"{a.name}: idéntica")
    else:
        changed = sum(1 for px in diff.convert("L").getdata() if px)
        print(f"{a.name}: difiere en {box} ({changed / (ia.size[0] * ia.size[1]):.2%} de los píxeles)")
        Image.composite(Image.new("RGB", ia.size, (220, 0, 0)), ib, diff.convert("L").point(lambda v: 255 if v else 0)).save(b_dir / f"DIFF_{a.name}")
