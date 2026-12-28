"""Génère les icônes PNG 192/512 (bibliothèque standard uniquement) :
fond violet nuit, carré dégradé orange->rose, lettre K sombre."""
import os
import struct
import zlib


def png(size, path):
    rows = []
    margin = int(size * 0.07)
    for y in range(size):
        row = bytearray()
        for x in range(size):
            if margin <= x < size - margin and margin <= y < size - margin:
                t = (x + y) / (2 * size)
                r = int(255 - 0 * t)
                g = int(176 - 83 * t)
                b = int(32 + 111 * t)
                px = bytes([r, g, b, 255])
                # Lettre K : barre verticale + deux diagonales, en violet nuit.
                kx, ky = x / size, y / size
                vertical = 0.34 < kx < 0.45 and 0.26 < ky < 0.74
                diag = 0.45 < kx < 0.72 and abs(abs(ky - 0.5) - (kx - 0.45) * 0.9) < 0.055
                if vertical or diag:
                    px = bytes([20, 9, 43, 255])
            else:
                px = bytes([20, 9, 43, 255])
            row += px
        rows.append(b"\x00" + bytes(row))

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    data = (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(b"".join(rows), 9))
            + chunk(b"IEND", b""))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(data)
    print("écrit", path)


if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    png(192, os.path.join(root, "icons", "icon-192.png"))
    png(512, os.path.join(root, "icons", "icon-512.png"))
