"""Draw production 3-cel strips from the original five authored sprite poses.
The artwork has a stable foot pivot. The middle cel is a tiny authored nod or
hop; wardrobe is transformed independently with the very same cel transform
from puppet-cels.js so that hats never slide or deform.
"""
from pathlib import Path
from PIL import Image
import json, re

root = Path(__file__).resolve().parents[1]
art = root / 'public/art'
out = art / 'motion'; out.mkdir(exist_ok=True)
W,H = 180,240
moods = ['calm','thinking','answered','happy','sad']
cels = json.loads(re.search(r'export const CELS=(\{[^;]+\});',(root/'public/puppet-cels.js').read_text()).group(1))
for idx in range(1,9):
    sources={m: Image.open(art/f'avatar-{idx:02}-{m}.webp').convert('RGBA') for m in moods}
    sheet=Image.new('RGBA',(7*W,5*H))
    for row,mood in enumerate(moods):
        frames=[]
        for pose,angle,dy in cels[mood]:
            src=sources[pose]
            # Pillow rotates counterclockwise, SVG rotates clockwise.
            if angle or dy:
                src=src.rotate(-angle, resample=Image.Resampling.BICUBIC, center=(180,456), translate=(0,dy))
            frames.append(src.resize((W,H),Image.Resampling.LANCZOS))
        for col in range(7):
            frame=frames[0 if col<3 else 1 if col<6 else 2]
            sheet.alpha_composite(frame,(col*W,row*H))
    sheet.save(out/f'puppet-{idx:02}.webp',quality=84,method=5,alpha_quality=100)
