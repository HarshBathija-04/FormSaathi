"""Draws the FormSaathi toolbar icons (blue circle with a white microphone) as PNGs, no extra libraries."""
import struct, zlib
from pathlib import Path

def inside(x, y):  # coordinates in 0..1
    if (x - .5) ** 2 + (y - .5) ** 2 > .25:
        return None
    mic = abs(x - .5) <= .11 and .2 <= y <= .55 or (x - .5) ** 2 + (y - .2) ** 2 <= .11 ** 2 or (x - .5) ** 2 + (y - .55) ** 2 <= .11 ** 2
    r = ((x - .5) ** 2 + (y - .5) ** 2) ** .5
    arc = .19 <= r <= .235 and y >= .5 and ((x - .5) ** 2 + (y - .55) ** 2) ** .5 >= .17
    stand = abs(x - .5) <= .022 and .7 <= y <= .8 or abs(y - .8) <= .022 and abs(x - .5) <= .1
    return (255, 255, 255) if mic or arc or stand else (30, 58, 138)

def png(size, path, ss=4):
    rows = []
    for py in range(size):
        row = bytearray([0])
        for px in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(ss):
                for sx in range(ss):
                    c = inside((px + (sx + .5) / ss) / size, (py + (sy + .5) / ss) / size)
                    if c:
                        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; acc[3] += 255
            n = ss * ss
            a = acc[3] // n
            row += bytes([acc[0] * 255 // max(acc[3], 1), acc[1] * 255 // max(acc[3], 1), acc[2] * 255 // max(acc[3], 1), a])
        rows.append(bytes(row))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)) \
        + chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b"")
    Path(path).write_bytes(data)

out = Path(__file__).resolve().parent.parent / "extension" / "icons"
for s in (16, 48, 128):
    png(s, out / f"{s}.png")
print("icons written to", out)
