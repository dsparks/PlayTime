#!/usr/bin/env python3
"""Draw PlayTime Hoops' app icons.

Run by hand when the mark changes; nothing in the app build depends on it,
because there is no app build:

    python basketball/icons/make-icons.py

The geometry is the same ball as the favicon in index.html, expressed on
the same 32-unit grid, so the tab icon and the home-screen icon cannot
drift apart. Colours are Blueprint's, since that is the default skin.
"""
import os

from PIL import Image, ImageDraw

NAVY = (11, 31, 51, 255)       # #0b1f33 — blueprint night ground
BALL = (255, 178, 122, 255)    # #ffb27a — blueprint night accent
SS = 4                         # supersampling, for clean edges

# the mark, on a 32x32 grid (matching the inline SVG favicon)
CIRCLE = (16, 16, 9)                      # cx, cy, r
CIRCLE_W = 2.4
SEAM_W = 1.6
SEAMS = [
    # straight seams: (x0, y0, x1, y1)
    ('line', (16, 7, 16, 25)),
    ('line', (7.4, 16, 24.6, 16)),
    # curved seams: cubic beziers (p0, c1, c2, p3)
    ('curve', ((9.8, 9.8), (13.4, 13.4), (13.4, 18.6), (9.8, 22.2))),
    ('curve', ((22.2, 9.8), (18.6, 13.4), (18.6, 18.6), (22.2, 22.2))),
]


def bezier(p0, c1, c2, p3, steps=72):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        u = 1 - t
        x = u ** 3 * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * p3[0]
        y = u ** 3 * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * p3[1]
        pts.append((x, y))
    return pts


def draw_mark(img, size, scale, ox, oy):
    """Draw the ball at `scale` units per grid unit, offset by (ox, oy)."""
    d = ImageDraw.Draw(img)
    T = lambda x, y: (ox + x * scale, oy + y * scale)

    cx, cy, r = CIRCLE
    box = [T(cx - r, cy - r), T(cx + r, cy + r)]
    d.ellipse([box[0][0], box[0][1], box[1][0], box[1][1]],
              outline=BALL, width=max(1, round(CIRCLE_W * scale)))

    w = max(1, round(SEAM_W * scale))
    for kind, spec in SEAMS:
        if kind == 'line':
            x0, y0, x1, y1 = spec
            d.line([T(x0, y0), T(x1, y1)], fill=BALL, width=w)
        else:
            pts = [T(x, y) for x, y in bezier(*spec)]
            d.line(pts, fill=BALL, width=w, joint='curve')


def rounded(size, radius_units, inset_units, bg):
    """A supersampled icon: rounded square of `bg`, ball inside it."""
    big = size * SS
    scale = big / 32.0
    img = Image.new('RGBA', (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    inset = inset_units * scale
    d.rounded_rectangle([inset, inset, big - inset - 1, big - inset - 1],
                        radius=radius_units * scale, fill=bg)
    draw_mark(img, big, scale, 0, 0)
    return img.resize((size, size), Image.LANCZOS)


def maskable(size, bg):
    """Full bleed, with the ball inside the 80% safe circle Android masks to."""
    big = size * SS
    img = Image.new('RGBA', (big, big), bg)
    # the mark occupies 62% of the width, centred — comfortably inside the
    # safe zone whatever shape the launcher crops it to
    span = big * 0.62
    scale = span / 32.0
    off = (big - span) / 2
    draw_mark(img, big, scale, off, off)
    return img.resize((size, size), Image.LANCZOS)


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    out = {
        'icon-192.png': rounded(192, 7, 0, NAVY),
        'icon-512.png': rounded(512, 7, 0, NAVY),
        'icon-maskable-512.png': maskable(512, NAVY),
        # iOS applies its own mask, so this one is drawn full bleed
        'apple-touch-icon.png': maskable(180, NAVY),
    }
    for name, img in out.items():
        path = os.path.join(here, name)
        img.save(path, 'PNG', optimize=True)
        print('wrote', path, img.size)


if __name__ == '__main__':
    main()
