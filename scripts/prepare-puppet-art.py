"""Normalize the original six generated atlas sheets into production game assets.

Usage: python scripts/prepare-puppet-art.py NEUTRAL THINKING READY HAPPY SAD WEARABLES
All sheets are 4x2, transparent. Maintain the identity-specific scale and align
poses by a foot pivot, not by the changing width of a raised arm. No upsampling
of facial features; the renderer treats each frame as a separate cel.
"""
from PIL import Image
from scipy import ndimage
import numpy as np
from pathlib import Path
import sys

ART = Path(__file__).resolve().parents[1] / 'public/art'
W, H, FOOT = 360, 480, 456
SCALE = .85
MOODS = ('calm', 'thinking', 'answered', 'happy', 'sad')

def cell(im, i):
    x0 = i % 4 * im.width // 4
    x1 = (i % 4 + 1) * im.width // 4
    y0 = i // 4 * im.height // 2
    y1 = (i // 4 + 1) * im.height // 2
    return im.crop((x0, y0, x1, y1)).convert('RGBA')

def clean(piece):
    a = np.array(piece)
    alpha = a[:, :, 3]
    labels, _ = ndimage.label(alpha > 70)
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    if len(counts) < 2 or counts.max() < 1000:
        raise ValueError('empty sprite')
    # Keep the actual connected silhouette and its antialiased boundary only.
    mask = ndimage.binary_dilation(labels == counts.argmax(), iterations=2)
    a[:, :, 3] = np.where(mask, np.clip((alpha.astype(float) - 20) * 255 / 230, 0, 255), 0).astype(np.uint8)
    return Image.fromarray(a)

def normalize(piece):
    cleaned = clean(piece)
    alpha = np.asarray(cleaned.getchannel('A'))
    yys, xxs = np.where(alpha > 96)
    top, bottom = int(yys.min()), int(yys.max())
    feet = xxs[yys >= bottom - max(12, (bottom - top) // 22)]
    pivot = (float(np.min(feet)) + float(np.max(feet)) + 1) / 2
    bbox = cleaned.getchannel('A').getbbox()
    sprite = cleaned.crop(bbox)
    # A common scale reflects the intentional difference between long and round dolls.
    scaling = min(SCALE, (W - 12) / sprite.width)
    sprite = sprite.resize((round(sprite.width * scaling), round(sprite.height * scaling)), Image.Resampling.LANCZOS)
    offset = (round(W/2 - (pivot - bbox[0]) * scaling), FOOT - sprite.height)
    if offset[0] < 2 or offset[0] + sprite.width > W - 2 or offset[1] < 2:
        raise ValueError(f'puppet extends outside stable canvas: {offset}, {sprite.size}')
    out = Image.new('RGBA', (W, H))
    out.alpha_composite(sprite, offset)
    return out

def main(args):
    if len(args) != 6:
        raise SystemExit(__doc__)
    sheets = [Image.open(f).convert('RGBA') for f in args]
    for i in range(8):
        for mood, sheet in zip(MOODS, sheets[:5]):
            im = normalize(cell(sheet, i))
            im.save(ART / f'avatar-{i+1:02}-{mood}.webp', quality=89, alpha_quality=100, method=5)
        item = clean(cell(sheets[5], i)); item = item.crop(item.getchannel('A').getbbox())
        item.thumbnail((320, 320), Image.Resampling.LANCZOS)
        item.save(ART / f'wearable-{i+1:02}.webp', quality=90, alpha_quality=100, method=5)
    # Separate the side flaps and ear pads from the generated product drawings.
    # Their native seams overlap on purpose; no facial buttons are obscured.
    for id,parts in {2:{'cap':(22,0,297,167),'left':(0,132,105,270),'right':(215,132,320,270)},8:{'band':(28,0,292,123),'left':(0,103,127,269),'right':(193,103,320,269)}}.items():
        item=Image.open(ART / f'wearable-{id:02}.webp').convert('RGBA')
        for name,box in parts.items():
            item.crop(box).save(ART / f'wearable-{id:02}-{name}.webp',quality=90,alpha_quality=100,method=5)


if __name__ == '__main__':
    main(sys.argv[1:])
