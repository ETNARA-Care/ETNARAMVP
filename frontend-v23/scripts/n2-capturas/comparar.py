"""N2 · compara píxel a píxel las capturas del portal de agencias entre la build de main y la de N2 (regresión)."""
import sys
from pathlib import Path
from PIL import Image, ImageChops

a_dir, b_dir = Path(sys.argv[1]), Path(sys.argv[2])
fail = 0
for a in sorted(a_dir.glob("2[4-9]_regresion_agencia*.png")):
    b = b_dir / a.name
    ia, ib = Image.open(a).convert("RGB"), Image.open(b).convert("RGB")
    if ia.size != ib.size:
        print(f"{a.name}: tamaño distinto {ia.size} vs {ib.size}"); fail += 1; continue
    box = ImageChops.difference(ia, ib).getbbox()
    print(f"{a.name}: {'idéntica' if box is None else f'difiere en {box}'}")
    fail += box is not None
sys.exit(1 if fail else 0)
