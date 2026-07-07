#!/usr/bin/env python3
# ─── Agro Hawk · Simulador completo (cámara + detecciones) ───────────────────
# Levanta el stream MJPEG y envía detecciones por WebSocket en un solo proceso.
#
# REQUISITOS:
#   pip install Pillow websockets supabase
#
# USO:
#   python simular_agro_hawk.py
#
# .env del backend debe tener:
#   DRONE_STREAM_URL=http://localhost:8080/video
# ─────────────────────────────────────────────────────────────────────────────

import asyncio
import io
import json
import math
import random
from socketserver import ThreadingMixIn
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
import requests as http_requests  # agregar al inicio si no está

def obtener_vuelo_activo(token):
    """Consulta la API y retorna el vuelo activo, o None si no hay."""
    try:
        res = http_requests.get(
            f"http://localhost:3000/api/vuelos",
            headers={"Authorization": f"Bearer {token}"},
            timeout=3
        )
        if res.status_code == 200:
            vuelos = res.json().get("data", [])
            activo = next((v for v in vuelos if v["estado"] == "activo"), None)
            return activo
    except Exception as e:
        print(f"[Detecciones] Error al obtener vuelo activo: {e}")
    return None

# ── Dependencias opcionales ───────────────────────────────────────────────────
try:
    from PIL import Image, ImageDraw
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "Pillow"])
    from PIL import Image, ImageDraw

try:
    import websockets
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "websockets"])
    import websockets

try:
    from supabase import create_client, Client
except ImportError:
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "supabase"])
    from supabase import create_client, Client

# ═════════════════════════════════════════════════════════════════════════════
# CONFIGURACIÓN  — edita solo este bloque
# ═════════════════════════════════════════════════════════════════════════════

BACKEND_WS    = "ws://localhost:3000"
MJPEG_PORT    = 8080
MJPEG_PATH    = "/video"
MJPEG_FPS     = 8

SUPABASE_URL      = "https://nohnwictlzmryomwzmqp.supabase.co"
SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5vaG53aWN0bHptcnlvbXd6bXFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAwMDAwNzAsImV4cCI6MjA5NTU3NjA3MH0.7lt70kDqykfdeGuMkFecaBA37Vq-I-zgZxhWYZfnNl0"
EMAIL             = "utm24090798@utma.edu.mx"
PASSWORD          = "Diego!10"

# ═════════════════════════════════════════════════════════════════════════════
# LOGIN SUPABASE
# ═════════════════════════════════════════════════════════════════════════════

def obtener_token():
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        print("⚠  Credenciales de Supabase no configuradas — continuando sin token")
        return None
    try:
        sb  = create_client(SUPABASE_URL, SUPABASE_ANON_KEY)
        res = sb.auth.sign_in_with_password({"email": EMAIL, "password": PASSWORD})
        if res.user:
            print("✓ Login correcto en Supabase")
            return res.session.access_token
        print("✗ Login fallido:", res)
        return None
    except Exception as e:
        print("✗ Error de login:", e)
        return None

# ═════════════════════════════════════════════════════════════════════════════
# DATOS DE SIMULACIÓN
# ═════════════════════════════════════════════════════════════════════════════

ENFERMEDADES = {
    "fresa":  [
        {"nombre": "botrytis",       "probabilidad": 0.40},
        {"nombre": "oidio",          "probabilidad": 0.30},
        {"nombre": "antracnosis",    "probabilidad": 0.20},
        {"nombre": "mancha_angular", "probabilidad": 0.10},
    ],
    "tomate": [
        {"nombre": "tizon_tardio",      "probabilidad": 0.35},
        {"nombre": "fusarium",          "probabilidad": 0.25},
        {"nombre": "mosca_blanca",      "probabilidad": 0.25},
        {"nombre": "mancha_bacteriana", "probabilidad": 0.15},
    ],
}

IMAGENES = {
    "fresa":  [
        "https://upload.wikimedia.org/wikipedia/commons/3/3a/Botrytis_on_strawberry.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/4/4a/Oidio_fresa.jpg",
    ],
    "tomate": [
        "https://upload.wikimedia.org/wikipedia/commons/5/5a/Tizon_tardio_tomate.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/6/6a/Fusarium_tomate.jpg",
    ],
}

def seleccionar_enfermedad(crop_type):
    enfermedades = ENFERMEDADES.get(crop_type, ENFERMEDADES["fresa"])
    acumulado = 0
    r = random.random()
    for e in enfermedades:
        acumulado += e["probabilidad"]
        if r <= acumulado:
            return e["nombre"]
    return enfermedades[0]["nombre"]

def generar_deteccion(vuelo_id, crop_type):
    return {
        "vuelo_id":     vuelo_id,
        "enfermedad":   seleccionar_enfermedad(crop_type),
        "confianza":    round(random.uniform(0.75, 0.97), 4),
        "crop_type":    crop_type,
        "coord_x":      round(random.uniform(0.15, 0.85), 4),
        "coord_y":      round(random.uniform(0.15, 0.85), 4),
        "imagen_url":   random.choice(IMAGENES[crop_type]),
        "detectado_en": time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime()),
    }

# ═════════════════════════════════════════════════════════════════════════════
# SERVIDOR MJPEG — corre en hilo separado para no bloquear async
# ═════════════════════════════════════════════════════════════════════════════

# Estado compartido del video (hilo-safe con lock)
cam_lock   = threading.Lock()
cam_estado = {
    "frame_num": 0,
    "lat":        21.8818,
    "lon":       -102.2916,
    "alt":        25.0,
    "vel":         4.2,
    "bateria":    87,
    "crop":       "FRESA",
    "detecciones_render": [],  # cajas a dibujar en el frame
}

# Paleta
C_BG    = (18, 30, 18)
C_VERDE = (80, 160, 60)
C_VERDE2= (50, 120, 40)
C_AMAR  = (230, 185, 50)
C_ROJO  = (200, 70, 70)
C_BLANC = (220, 220, 220)
C_GRIS  = (120, 130, 120)

BOUNDARY = b"--agroboundary"

def _generar_jpeg(crop_label):
    W, H = 640, 480
    img  = Image.new("RGB", (W, H), C_BG)
    draw = ImageDraw.Draw(img, "RGBA")

    with cam_lock:
        fn  = cam_estado["frame_num"]
        lat = cam_estado["lat"]
        lon = cam_estado["lon"]
        alt = cam_estado["alt"]
        vel = cam_estado["vel"]
        bat = cam_estado["bateria"]

    t = fn / MJPEG_FPS

    # Hileras de cultivo
    for i in range(18):
        y0  = int(i * H / 18)
        y1  = int((i + 0.6) * H / 18)
        off = int(math.sin(t * 0.3 + i * 0.4) * 4)
        c   = C_VERDE if i % 2 == 0 else C_VERDE2
        draw.rectangle([off, y0, W + off, y1], fill=c)

    # Línea de escaneo
    sy = int((math.sin(t * 0.6) * 0.5 + 0.5) * H)
    draw.rectangle([0, sy - 1, W, sy + 1], fill=(100, 230, 100, 90))

    # Detecciones simuladas (aparecen periódicamente)
    with cam_lock:
        if fn % 14 == 0:
            cam_estado["detecciones_render"].append({
                "x": random.randint(70, W - 120),
                "y": random.randint(70, H - 100),
                "r": random.randint(28, 50),
                "label": random.choice(
                    ENFERMEDADES.get(crop_label.lower(), ENFERMEDADES["fresa"])
                )["nombre"].upper(),
                "conf": random.randint(76, 97),
                "ttl":  45,
            })

        vivas = []
        for d in cam_estado["detecciones_render"]:
            alpha = min(255, int(d["ttl"] * 5.6))
            r = d["r"]
            draw.rectangle(
                [d["x"]-r, d["y"]-r, d["x"]+r, d["y"]+r],
                outline=(*C_ROJO, alpha), width=2
            )
            # Esquinas HUD
            for sx, sy_ in [(-1,-1),(1,-1),(-1,1),(1,1)]:
                x0 = d["x"] + sx*r;  y0_ = d["y"] + sy_*r
                draw.line([x0, y0_, x0 - sx*10, y0_], fill=(*C_AMAR, alpha), width=2)
                draw.line([x0, y0_, x0, y0_ - sy_*10], fill=(*C_AMAR, alpha), width=2)
            # Etiqueta
            draw.rectangle(
                [d["x"]-r, d["y"]-r-18, d["x"]+r, d["y"]-r],
                fill=(*C_ROJO, alpha)
            )
            draw.text((d["x"]-r+3, d["y"]-r-16),
                      f"{d['label']} {d['conf']}%", fill=C_BLANC)
            d["ttl"] -= 1
            if d["ttl"] > 0:
                vivas.append(d)
        cam_estado["detecciones_render"] = vivas
        cam_estado["frame_num"] += 1
        cam_estado["lat"] += 0.000008
        cam_estado["lon"] += 0.000005
        cam_estado["alt"]  = 25 + math.sin(t * 0.2) * 1.5
        cam_estado["vel"]  = 4.2 + math.sin(t * 0.5) * 0.8
        if fn % 60 == 0:
            cam_estado["bateria"] = max(0, cam_estado["bateria"] - 1)

    # HUD superior
    draw.rectangle([0, 0, W, 36], fill=(0, 0, 0, 170))
    draw.text((8,  8),  "⬡ AGRO HAWK  DRON SIM", fill=C_AMAR)
    draw.text((8,  22), f"FRAME #{fn:05d}   {time.strftime('%H:%M:%S')}", fill=C_GRIS)
    draw.text((370, 8), f"LAT {lat:.4f}  LON {lon:.4f}", fill=C_GRIS)
    draw.text((370,22), f"CULTIVO: {crop_label}", fill=C_VERDE)

    # HUD inferior
    draw.rectangle([0, H-36, W, H], fill=(0, 0, 0, 170))
    bat_c = C_AMAR if bat > 20 else C_ROJO
    draw.text((8,   H-28), f"ALT {alt:.1f}m",   fill=C_BLANC)
    draw.text((100, H-28), f"VEL {vel:.1f}m/s", fill=C_BLANC)
    draw.text((210, H-28), f"BAT {bat}%",        fill=bat_c)
    draw.text((460, H-28), "SRC: SIMULADO",      fill=C_GRIS)

    # Retícula
    cx, cy = W//2, H//2
    draw.line([cx-20, cy, cx-8, cy],  fill=(*C_AMAR, 160), width=1)
    draw.line([cx+8,  cy, cx+20, cy], fill=(*C_AMAR, 160), width=1)
    draw.line([cx, cy-20, cx, cy-8],  fill=(*C_AMAR, 160), width=1)
    draw.line([cx, cy+8,  cx, cy+20], fill=(*C_AMAR, 160), width=1)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=75)
    return buf.getvalue()


class MJPEGHandler(BaseHTTPRequestHandler):
    crop_label = "FRESA"  # se sobreescribe al iniciar

    def log_message(self, *args):
        pass  # silenciar logs HTTP

    def do_GET(self):
        if self.path != MJPEG_PATH:
            self.send_response(404)
            self.end_headers()
            return

        self.send_response(200)
        self.send_header("Content-Type",
                         "multipart/x-mixed-replace; boundary=agroboundary")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        print(f"[Cámara] Cliente de video conectado")

        try:
            while True:
                frame  = _generar_jpeg(MJPEGHandler.crop_label)
                header = (
                    BOUNDARY + b"\r\n"
                    b"Content-Type: image/jpeg\r\n"
                    b"Content-Length: " + str(len(frame)).encode() + b"\r\n\r\n"
                )
                self.wfile.write(header + frame + b"\r\n")
                self.wfile.flush()
                time.sleep(1 / MJPEG_FPS)
        except (BrokenPipeError, ConnectionResetError):
            pass

from socketserver import ThreadingMixIn

class ThreadedHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True

def iniciar_servidor_mjpeg(crop_type):
    MJPEGHandler.crop_label = crop_type.upper()
    with cam_lock:
        cam_estado["crop"] = crop_type.upper()
    srv = ThreadedHTTPServer(("0.0.0.0", MJPEG_PORT), MJPEGHandler)
    print(f"[Cámara] Stream MJPEG en http://localhost:{MJPEG_PORT}{MJPEG_PATH}")
    srv.serve_forever()


# ═════════════════════════════════════════════════════════════════════════════
# EMISOR DE DETECCIONES — corre en el loop asyncio principal
# ═════════════════════════════════════════════════════════════════════════════

async def emitir_detecciones(token, crop_type, intervalo, total):
    print(f"[Detecciones] Conectando al WebSocket {BACKEND_WS}...")
    try:
        async with websockets.connect(
            BACKEND_WS, ping_interval=None, ping_timeout=None
        ) as ws:
            print("[Detecciones] ✓ Conectado\n")
            enviadas = 0
            vuelo_id_actual = None

            while total == 0 or enviadas < total:

                # Obtener vuelo activo en cada ciclo
                vuelo = obtener_vuelo_activo(token)

                if not vuelo:
                    print("[Detecciones] ⏳ Sin vuelo activo — esperando...")
                    await asyncio.sleep(3)
                    continue

                # Si cambió el vuelo, avisar en consola
                if vuelo["id"] != vuelo_id_actual:
                    vuelo_id_actual = vuelo["id"]
                    crop_type       = vuelo.get("crop_type", crop_type)
                    print(f"\n[Detecciones] ✓ Vuelo activo: {vuelo_id_actual} ({crop_type})\n")

                det = generar_deteccion(vuelo_id_actual, crop_type)
                await ws.send(json.dumps({"tipo": "detecciones", "data": [det]}))
                enviadas += 1
                pct = round(det["confianza"] * 100)
                print(f"  [{enviadas}] {det['enfermedad'].upper()} "
                      f"— {pct}%  "
                      f"@ ({det['coord_x']:.2f}, {det['coord_y']:.2f})  ✓")
                await asyncio.sleep(intervalo)

    except Exception as e:
        print(f"[Detecciones] ✗ Error: {e}")

# ═════════════════════════════════════════════════════════════════════════════
# MAIN
# ═════════════════════════════════════════════════════════════════════════════

def main():
    print("""
╔══════════════════════════════════════════════════╗
║   Agro Hawk · Simulador completo (cámara + IA)   ║
╚══════════════════════════════════════════════════╝
    """)

    token = obtener_token()

    crop_type = "tomate" if input("Cultivo por defecto (1=fresa, 2=tomate): ").strip() == "2" else "fresa"
    intervalo = {"1": 5, "2": 10, "3": 20}.get(
                    input("Intervalo (1=5s, 2=10s, 3=20s): ").strip(), 10)
    total_inp = input("¿Cuántas detecciones por vuelo? (Enter=infinito): ").strip()
    total     = int(total_inp) if total_inp.isdigit() else 0

    # Cámara en hilo separado
    hilo_cam = threading.Thread(
        target=iniciar_servidor_mjpeg,
        args=(crop_type,),
        daemon=True
    )
    hilo_cam.start()
    time.sleep(0.5)

    print(f"\n[Info] Esperando vuelo activo en el dashboard...\n")

    try:
        asyncio.run(emitir_detecciones(token, crop_type, intervalo, total))
    except KeyboardInterrupt:
        print("\n[Simulador] Detenido.")

if __name__ == "__main__":
    main()
