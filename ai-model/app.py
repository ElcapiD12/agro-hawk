# ─── Agro Hawk · app.py ───────────────────────────────────────────────────────
#
# Servidor Flask que expone el detector YOLOv8 como una API REST.
#
# ¿Por qué Flask y no directamente en Node.js?
# Node.js es excelente para WebSockets y API REST, pero el ecosistema
# de Machine Learning vive en Python — PyTorch, OpenCV, ultralytics.
# Flask es un servidor web minimalista en Python, perfecto para esto.
#
# ¿Cómo se comunican Node.js y Flask?
# Node.js hace POST a http://localhost:5000/detect con el frame en base64.
# Flask procesa la imagen con el modelo y devuelve las detecciones en JSON.
# Todo ocurre en la misma máquina (localhost) así que la latencia es mínima.
#
# Endpoints:
#   POST /detect   → analizar un frame
#   GET  /health   → verificar que el servidor está corriendo
#   GET  /info     → información del modelo cargado
# ──────────────────────────────────────────────────────────────────────────────

from flask import Flask, request, jsonify
from flask_cors import CORS

from detector import Detector, CLASES

# ── Inicializar Flask ─────────────────────────────────────────────────────────
app = Flask(__name__)

# CORS permite que Node.js (corriendo en otro puerto) haga peticiones a Flask.
# Sin esto el navegador bloquearía las peticiones cross-origin.
# Como solo recibimos peticiones de localhost, es seguro habilitarlo.
CORS(app)

# ── Inicializar el detector ───────────────────────────────────────────────────
# Se carga UNA SOLA VEZ al arrancar el servidor.
# Cargar un modelo de ML es costoso (puede tardar 2-5 segundos).
# Si lo cargáramos en cada request el sistema sería demasiado lento.
print("[App] Inicializando detector...")
detector = Detector()
print(f"[App] Detector listo. Modo: {'DEMO' if detector.modo_demo else 'MODELO REAL'}")


# ── POST /detect ───────────────────────────────────────────────────────────────
# El endpoint principal. Node.js lo llama cada N frames del video del dron.
#
# Body esperado (JSON):
# {
#   "image":     "base64string...",   <- frame JPEG en base64
#   "crop_type": "fresa"              <- tipo de cultivo
# }
#
# Respuesta exitosa:
# {
#   "detecciones": [
#     { "label": "botrytis", "confidence": 0.89, "x": 0.45, "y": 0.32, ... }
#   ],
#   "imagen_url": null
# }

@app.route("/detect", methods=["POST"])
def detect():
    try:
        datos = request.get_json()

        # Validar que llegaron los campos requeridos
        if not datos:
            return jsonify({"error": "Body JSON requerido"}), 400

        frame_base64 = datos.get("image")
        crop_type    = datos.get("crop_type", "fresa")

        if not frame_base64:
            return jsonify({"error": "Campo 'image' requerido"}), 400

        # Validar que el crop_type es válido
        if crop_type not in CLASES:
            return jsonify({
                "error": f"crop_type inválido. Opciones: {list(CLASES.keys())}"
            }), 400

        # Correr la detección
        resultado = detector.analizar(frame_base64, crop_type)

        return jsonify(resultado), 200

    except Exception as e:
        print(f"[App] Error en /detect: {e}")
        return jsonify({"error": str(e)}), 500


# ── GET /health ────────────────────────────────────────────────────────────────
# Node.js puede llamar a esto para verificar que Flask está corriendo
# antes de intentar enviar frames.

@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "ok":     True,
        "servicio": "Agro Hawk AI",
        "modo":   "demo" if detector.modo_demo else "modelo",
    }), 200


# ── GET /info ──────────────────────────────────────────────────────────────────
# Devuelve información detallada del estado del modelo.
# Útil para debugging y para mostrar en el dashboard.

@app.route("/info", methods=["GET"])
def info():
    return jsonify(detector.obtener_info()), 200


# ── Arrancar servidor ─────────────────────────────────────────────────────────
# debug=False en producción — en desarrollo puedes ponerlo en True
# para que Flask recargue automáticamente cuando editas el código.
#
# host="0.0.0.0" permite que Node.js lo alcance desde localhost.
# port=5000 debe coincidir con INFERENCE_URL en el .env del backend.

if __name__ == "__main__":
    print("""
╔══════════════════════════════════════╗
║      Agro Hawk AI Server · v1.0      ║
║   http://localhost:5000              ║
║   POST /detect  — analizar frame     ║
║   GET  /health  — estado             ║
║   GET  /info    — info del modelo    ║
╚══════════════════════════════════════╝
    """)
    app.run(host="0.0.0.0", port=5000, debug=False)