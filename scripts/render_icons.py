#!/usr/bin/env python3
"""Render GSFC SmartPark logo PNGs from the exact SVG badge geometry."""
from PIL import Image, ImageDraw

NAVY_TOP = (23, 58, 107)     # #173A6B
NAVY_BOT = (13, 34, 66)      # #0D2242
ACCENT = (47, 128, 237)      # #2F80ED
WHITE = (255, 255, 255)


def render(size: int) -> Image.Image:
    s = size / 64.0
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Gradient background inside rounded rect
    grad = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grad)
    for y in range(size):
        t = y / max(1, size - 1)
        col = tuple(int(NAVY_TOP[i] + (NAVY_BOT[i] - NAVY_TOP[i]) * t) for i in range(3)) + (255,)
        gdraw.line([(0, y), (size, y)], fill=col)

    mask = Image.new("L", (size, size), 0)
    mdraw = ImageDraw.Draw(mask)
    pad = 2 * s
    mdraw.rounded_rectangle([pad, pad, size - pad, size - pad], radius=14 * s, fill=255)
    img.paste(grad, (0, 0), mask)

    # Accent bar (parking bay marking)
    draw.rounded_rectangle(
        [12 * s, 50 * s, 52 * s, 53 * s], radius=1.5 * s, fill=ACCENT + (255,)
    )

    # Geometric P: stem + right-half ring bowl with counter
    # stem (x20–28) + bowl connector (x28–33 above the bowl midline)
    draw.rectangle([20 * s, 12 * s, 28 * s, 52 * s], fill=WHITE)
    draw.rectangle([28 * s, 12 * s, 33 * s, 36 * s], fill=WHITE)
    # bowl outer right half (circle center (33,24) r=12)
    draw.pieslice([21 * s, 12 * s, 45 * s, 36 * s], start=-90, end=90, fill=WHITE)
    # inner counter (circle center (33,24) r=5) — punch back to transparent-ish badge
    counter = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    cd = ImageDraw.Draw(counter)
    cd.pieslice([28 * s, 19 * s, 38 * s, 29 * s], start=-90, end=90, fill=(0, 0, 0, 255))
    # also clear left part of the counter rectangle up to the stem edge
    cd.rectangle([28 * s, 19 * s, 33 * s, 29 * s], fill=(0, 0, 0, 255))
    # apply counter by drawing the badge gradient slice back
    img.paste(grad, (0, 0), counter.split()[3])

    return img


def main():
    render(512).save("public/icon-512.png")
    render(192).save("public/icon-192.png")
    render(180).save("public/apple-touch-icon.png")
    render(32).save("public/favicon-32x32.png")
    render(32).save("public/favicon.ico", sizes=[(32, 32)])
    render(48).save("public/icon-48.png")
    print("icons rendered")


if __name__ == "__main__":
    main()
