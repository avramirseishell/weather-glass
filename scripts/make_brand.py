"""Generate the original Weather Glass transparent icon, no external assets."""
from pathlib import Path
import math
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1] / "custom_components/weather_glass/brand"
ROOT.mkdir(parents=True, exist_ok=True)

def rounded_distance(x, y, x1, y1, x2, y2, r):
    qx = abs(x - (x1 + x2) / 2) - ((x2 - x1) / 2 - r)
    qy = abs(y - (y1 + y2) / 2) - ((y2 - y1) / 2 - r)
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r

def pixel(x, y):
    d = rounded_distance(x, y, 10, 10, 118, 118, 24)
    if d > 0:
        return (0, 0, 0, 0)
    # Glass pane rim and navy-to-teal gradient.
    if d >= -3:
        return (155, 218, 241, 255)
    t = min(1, max(0, (x + y) / 240))
    color = (int(15 + t * 10), int(39 + t * 40), int(68 + t * 38), 255)
    # Soft sun behind a cloud, two window-like rain drops.
    if (x - 76) ** 2 + (y - 43) ** 2 < 21 ** 2:
        color = (255, 188, 87, 255)
    lobes = [(42, 63, 17), (56, 49, 22), (77, 61, 19), (88, 66, 12)]
    if any((x - cx) ** 2 + (y - cy) ** 2 < r * r for cx, cy, r in lobes) or (40 < x < 90 and 63 < y < 77):
        color = (208, 235, 247, 255)
    for cx, cy in ((49, 91), (81, 100)):
        yy = y - cy
        radius = 7 * min(1, max(0, (yy + 13) / 10))
        if -13 < yy < 8 and abs(x - cx) < radius * math.sqrt(max(0, 1 - (max(0, yy) / 8) ** 2)):
            color = (85, 189, 238, 255)
    return color

def png(size, name):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            samples = [pixel((x + dx) * 128 / size, (y + dy) * 128 / size) for dx in (.25, .75) for dy in (.25, .75)]
            alpha = sum(p[3] for p in samples)
            rows.extend([round(sum(p[i] * p[3] for p in samples) / alpha) if alpha else 0 for i in range(3)] + [round(alpha / 4)])
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b"")
    (ROOT / name).write_bytes(data)

png(256, "icon.png")
png(512, "icon@2x.png")
