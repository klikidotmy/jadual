#!/usr/bin/env python3
"""Kecilkan cover video jadi gambar 3:4 (macam grid profil). stdin: [[png, webp], ...]. Dipanggil oleh kemas.mjs."""
import json, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image


def buat(x):
    masuk, keluar = x
    try:
        im = Image.open(masuk).convert("RGB")
        w, h = im.size
        t = min(h, w * 4 // 3)
        a = (h - t) // 2
        im.crop((0, a, w, a + t)).resize((144, 192), Image.LANCZOS).save(keluar, "WEBP", quality=62, method=6)
        return 1
    except Exception as e:  # satu cover rosak tak patut hentikan yang lain
        print(f"gambar gagal: {masuk}: {e}", file=sys.stderr)
        return 0


with ThreadPoolExecutor(4) as ex:
    print(sum(ex.map(buat, json.load(sys.stdin))))
