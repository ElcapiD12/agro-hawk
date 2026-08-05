#!/usr/bin/env python3
# ─── Agro Hawk · Simulador de cámara (MJPEG + telemetría) ────────────────────
# Sirve un stream MJPEG falso que streamService.js consume como si fuera
# el dron real, más un endpoint de telemetría que el dashboard consulta
# para que los números coincidan con lo que se ve en el video.
#
# REQUISITOS: pip install Pillow
# USO: python simular_agro_hawk.py

import io
import math
import random
import sys
import time
import json
from socketserver import ThreadingMixIn
from http.server import BaseHTTPRequestHandler, HTTPServer

try:
    from PIL import Image, ImageDraw
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "Pillow"])
    from PIL import Image, ImageDraw

MJPEG_PORT = 8080
MJPEG_PATH = "/video"
TELEMETRY_PATH = "/telemetry"
MJPEG_FPS  = 8

import threading
cam_lock   = threading.Lock()
cam_estado = {
    "frame_num": 0,
    "lat": 21.8818, "lon": -102.2916,
    "alt": 25.0, "vel": 4.2, "bateria": 100,
    "crop": "FRESA",
    "detecciones_render": [],
}

ENFERMEDADES = {
    "fresa":  ["botrytis", "oidio", "antracnosis", "mancha_angular"],
    "tomate": ["tizon_tardio", "fusarium", "mosca_blanca", "mancha_bacteriana"],
}

C_BG, C_VERDE, C_VERDE2 = (18, 30, 18), (80, 160, 60), (50, 120, 40)
C_AMAR, C_ROJO, C_BLANC, C_GRIS = (230, 185, 50), (200, 70, 70), (220, 220, 220), (120, 130, 120)
BOUNDARY = b"--agroboundary"


def _generar_jpeg(crop_label):
    W, H = 640, 480
    img  = Image.new("RGB", (W, H), C_BG)
    draw = ImageDraw.Draw(img, "RGBA")

    with cam_lock:
        fn  = cam_estado["frame_num"]
        lat, lon = cam_estado["lat"], cam_estado["lon"]
        alt, vel, bat = cam_estado["alt"], cam_estado["vel"], cam_estado["bateria"]

    t = fn / MJPEG_FPS

    # ── Deriva de cámara — simula leve inestabilidad por viento ──────────────
    sway_x = int(math.sin(t * 0.15) * 6)
    sway_y = int(math.cos(t * 0.11) * 4)

    for i in range(18):
        y0  = int(i * H / 18) + sway_y
        y1  = int((i + 0.6) * H / 18) + sway_y
        off = int(math.sin(t * 0.3 + i * 0.4) * 4) + sway_x
        c   = C_VERDE if i % 2 == 0 else C_VERDE2
        draw.rectangle([off, y0, W + off, y1], fill=c)

    sy = int((math.sin(t * 0.6) * 0.5 + 0.5) * H) + sway_y
    draw.rectangle([0, sy - 1, W, sy + 1], fill=(100, 230, 100, 90))

    with cam_lock:
        vivas = []
        for d in cam_estado["detecciones_render"]:
            alpha = min(255, int(d["ttl"] * 5.6))
            r = d["r"]
            dx, dy = d["x"] + sway_x, d["y"] + sway_y
            draw.rectangle([dx-r, dy-r, dx+r, dy+r], outline=(*C_ROJO, alpha), width=2)
            for sx, sy_ in [(-1,-1),(1,-1),(-1,1),(1,1)]:
                x0, y0_ = dx + sx*r, dy + sy_*r
                draw.line([x0, y0_, x0 - sx*10, y0_], fill=(*C_AMAR, alpha), width=2)
                draw.line([x0, y0_, x0, y0_ - sy_*10], fill=(*C_AMAR, alpha), width=2)
            draw.rectangle([dx-r, dy-r-18, dx+r, dy-r], fill=(*C_ROJO, alpha))
            draw.text((dx-r+3, dy-r-16), f"{d['label']} {d['conf']}%", fill=C_BLANC)
            d["ttl"] -= 1
            if d["ttl"] > 0:
                vivas.append(d)

        # Detección visual ocasional (solo cosmética — la real la genera Flask)
        if fn % 40 == 0 and random.random() < 0.3:
            vivas.append({
                "x": random.randint(70, W - 120), "y": random.randint(70, H - 100),
                "r": random.randint(28, 50),
                "label": random.choice(ENFERMEDADES.get(crop_label.lower(), ENFERMEDADES["fresa"])).upper(),
                "conf": random.randint(76, 97), "ttl": 45,
            })

        cam_estado["detecciones_render"] = vivas
        cam_estado["frame_num"] += 1
        cam_estado["lat"] += 0.000008
        cam_estado["lon"] += 0.000005
        cam_estado["alt"]  = 25 + math.sin(t * 0.2) * 1.5
        cam_estado["vel"]  = 4.2 + math.sin(t * 0.5) * 0.8
        if fn % 60 == 0:
            cam_estado["bateria"] = max(0, cam_estado["bateria"] - 1)

    draw.rectangle([0, 0, W, 36], fill=(0, 0, 0, 170))
    draw.text((8, 8), "⬡ AGRO HAWK  DRON SIM", fill=C_AMAR)
    draw.text((8, 22), f"FRAME #{fn:05d}   {time.strftime('%H:%M:%S')}", fill=C_GRIS)
    draw.text((370, 8), f"LAT {lat:.4f}  LON {lon:.4f}", fill=C_GRIS)
    draw.text((370, 22), f"CULTIVO: {crop_label}", fill=C_VERDE)

    draw.rectangle([0, H-36, W, H], fill=(0, 0, 0, 170))
    bat_c = C_AMAR if bat > 20 else C_ROJO
    draw.text((8, H-28), f"ALT {alt:.1f}m", fill=C_BLANC)
    draw.text((100, H-28), f"VEL {vel:.1f}m/s", fill=C_BLANC)
    draw.text((210, H-28), f"BAT {bat}%", fill=bat_c)
    draw.text((460, H-28), "SRC: SIMULADO", fill=C_GRIS)

    cx, cy = W//2, H//2  # retícula fija — representa el centro de cámara, no se mueve
    draw.line([cx-20, cy, cx-8, cy], fill=(*C_AMAR, 160), width=1)
    draw.line([cx+8, cy, cx+20, cy], fill=(*C_AMAR, 160), width=1)
    draw.line([cx, cy-20, cx, cy-8], fill=(*C_AMAR, 160), width=1)
    draw.line([cx, cy+8, cx, cy+20], fill=(*C_AMAR, 160), width=1)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=75)
    return buf.getvalue()


class MJPEGHandler(BaseHTTPRequestHandler):
    crop_label = "FRESA"

    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == MJPEG_PATH:
            self.send_response(200)
            self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=agroboundary")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            print("[Cámara] Cliente de video conectado")
            try:
                while True:
                    frame = _generar_jpeg(MJPEGHandler.crop_label)
                    header = (BOUNDARY + b"\r\nContent-Type: image/jpeg\r\n"
                              b"Content-Length: " + str(len(frame)).encode() + b"\r\n\r\n")
                    self.wfile.write(header + frame + b"\r\n")
                    self.wfile.flush()
                    time.sleep(1 / MJPEG_FPS)
            except (BrokenPipeError, ConnectionResetError):
                pass

        elif self.path == TELEMETRY_PATH:
            with cam_lock:
                data = {
                    "bateria": cam_estado["bateria"],
                    "alt":     cam_estado["alt"],
                    "vel":     cam_estado["vel"],
                    "frame_num": cam_estado["frame_num"],
                }
            body = json.dumps(data).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(body)

        else:
            self.send_response(404)
            self.end_headers()


class ThreadedHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True


def main():
    print("""
╔══════════════════════════════════════════════════╗
║   Agro Hawk · Simulador de cámara               ║
╚══════════════════════════════════════════════════╝
    """)
    crop_type = "tomate" if input("Cultivo (1=fresa, 2=tomate): ").strip() == "2" else "fresa"
    MJPEGHandler.crop_label = crop_type.upper()
    with cam_lock:
        cam_estado["crop"] = crop_type.upper()

    print(f"[Cámara] Stream MJPEG en http://localhost:{MJPEG_PORT}{MJPEG_PATH}")
    print(f"[Cámara] Telemetría en  http://localhost:{MJPEG_PORT}{TELEMETRY_PATH}")
    srv = ThreadedHTTPServer(("0.0.0.0", MJPEG_PORT), MJPEGHandler)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n[Simulador] Detenido.")


if __name__ == "__main__":
    main()