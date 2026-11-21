"""Separate a foreground inside a selected rectangle using local OpenCV."""
import json
import sys
from pathlib import Path

import cv2
import numpy as np


def prepare(frame):
    height, width = frame.shape[:2]
    scale = min(1, 640 / max(width, height))
    width = max(4, int(width * scale) // 2 * 2)
    height = max(4, int(height * scale) // 2 * 2)
    return cv2.resize(frame, (width, height), interpolation=cv2.INTER_AREA)


def cutout(frame, selection, output):
    height, width = frame.shape[:2]
    # One pixel of known background around the candidate rectangle is required.
    x = min(width - 3, max(1, round(selection["x"] * width)))
    y = min(height - 3, max(1, round(selection["y"] * height)))
    w = min(width - x - 1, max(2, round(selection["w"] * width)))
    h = min(height - y - 1, max(2, round(selection["h"] * height)))
    mask = np.zeros((height, width), dtype=np.uint8)
    cv2.grabCut(
        frame, mask, (x, y, w, h), np.zeros((1, 65)), np.zeros((1, 65)),
        2, cv2.GC_INIT_WITH_RECT,
    )
    matte = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    rgba = cv2.cvtColor(frame, cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = cv2.GaussianBlur(matte, (3, 3), .55)
    if not cv2.imwrite(str(output), rgba):
        raise RuntimeError("No se pudo escribir el recorte local")
    return int(np.count_nonzero(matte))


def main():
    cv2.setNumThreads(1)
    request = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    source = request["source"]
    output = Path(request["output"])
    selection = request["mask"]
    if request["image"]:
        frame = cv2.imdecode(np.fromfile(source, dtype=np.uint8), cv2.IMREAD_COLOR)
        if frame is None:
            raise RuntimeError("No se pudo leer la imagen")
        pixels = cutout(prepare(frame), selection, output / "0000.png")
        if not pixels:
            raise RuntimeError("No se encontró sujeto dentro de la selección")
        return

    video = cv2.VideoCapture(source)
    if not video.isOpened():
        raise RuntimeError("No se pudo leer el vídeo")
    try:
        target_fps = request["fps"]
        source_fps = video.get(cv2.CAP_PROP_FPS) or target_fps
        video.set(cv2.CAP_PROP_POS_MSEC, request["offset"] * 1000)
        next_sample = 0
        decoded = written = pixels = 0
        while written < round(request["duration"] * target_fps):
            ok, frame = video.read()
            if not ok:
                break
            elapsed = decoded / source_fps
            decoded += 1
            if elapsed + .5 / source_fps < next_sample:
                continue
            prepared = prepare(frame)
            while elapsed + .5 / source_fps >= next_sample and written < round(request["duration"] * target_fps):
                pixels += cutout(prepared, selection, output / f"{written:04d}.png")
                written += 1
                next_sample = written / target_fps
        if written < 2 or not pixels:
            raise RuntimeError("No se encontró un sujeto en el tramo seleccionado")
    finally:
        video.release()


if __name__ == "__main__":
    main()
