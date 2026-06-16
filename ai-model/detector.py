# ─── Agro Hawk · detector.py ──────────────────────────────────────────────────
#
# Lógica principal de detección de enfermedades usando YOLOv8.
#
# ¿Qué es YOLOv8?
# YOLO significa "You Only Look Once". Es un modelo de visión artificial
# que analiza una imagen completa en un solo paso y detecta objetos
# con su ubicación (bounding box) y confianza.
# La versión 8 (de Ultralytics) es la más moderna y fácil de usar.
#
# ¿Cómo funciona para nuestro caso?
# 1. Recibe un frame JPEG en base64 del backend Node.js
# 2. Lo convierte a imagen con OpenCV
# 3. Lo pasa al modelo YOLOv8 entrenado con Plant Village
# 4. Devuelve las detecciones: enfermedad, confianza, coordenadas
#
# Hay DOS modos de operación:
#   - Con modelo entrenado: usa el archivo .pt generado por train.py
#   - Sin modelo (demo): genera detecciones simuladas para desarrollo
#     Esto es crucial para poder desarrollar el dashboard sin necesitar
#     el modelo entrenado desde el primer día.
# ──────────────────────────────────────────────────────────────────────────────

import base64
import os
import random
import time
from pathlib import Path

import cv2
import numpy as np

# ── Importar YOLOv8 ───────────────────────────────────────────────────────────
# ultralytics es el paquete oficial de YOLOv8.
# Si no está instalado, el detector corre en modo demo automáticamente.
try:
    from ultralytics import YOLO
    YOLO_DISPONIBLE = True
except ImportError:
    YOLO_DISPONIBLE = False
    print("[Detector] ultralytics no instalado. Corriendo en modo DEMO.")

# ── Configuración ─────────────────────────────────────────────────────────────

# Ruta al modelo entrenado
# train.py lo genera en esta ubicación después del entrenamiento
RUTA_MODELO = Path(__file__).parent / "modelo" / "agro_hawk.pt"

# Umbral mínimo de confianza para reportar una detección
# 0.75 = 75% de certeza mínima
CONFIANZA_MINIMA = 0.75

# Enfermedades que el modelo puede detectar, organizadas por cultivo
# Estas son las clases que entrenamos con Plant Village
CLASES = {
    "fresa": [
        "botrytis",        # Moho gris — la más común en fresa
        "oidio",           # Cenicilla
        "antracnosis",     # Mancha café en frutos
        "mancha_angular",  # Mancha bacteriana en hojas
        "sana",            # Planta sana — clase necesaria para el modelo
    ],
    "tomate": [
        "tizon_tardio",       # Phytophthora — muy destructivo
        "fusarium",           # Pudrición del tallo
        "mosca_blanca",       # Plaga de insecto
        "mancha_bacteriana",  # Xanthomonas
        "sana",
    ],
}

# Todas las enfermedades en una lista plana (sin "sana")
# Se usa para el modo demo
TODAS_ENFERMEDADES = [
    e for cultivo in CLASES.values()
    for e in cultivo
    if e != "sana"
]


# ── Clase principal del detector ───────────────────────────────────────────────

class Detector:
    """
    Detector de enfermedades en cultivos usando YOLOv8.

    Uso básico:
        detector = Detector()
        resultado = detector.analizar(frame_base64, crop_type="fresa")
    """

    def __init__(self):
        self.modelo      = None
        self.modo_demo   = False
        self._cargar_modelo()

    # ── Cargar modelo ──────────────────────────────────────────────────────────

    def _cargar_modelo(self):
        """
        Intenta cargar el modelo entrenado.
        Si no existe o YOLOv8 no está instalado, activa el modo demo.
        """
        if not YOLO_DISPONIBLE:
            print("[Detector] Modo DEMO activado — ultralytics no disponible.")
            self.modo_demo = True
            return

        if not RUTA_MODELO.exists():
            print(f"[Detector] Modelo no encontrado en {RUTA_MODELO}")
            print("[Detector] Modo DEMO activado — ejecuta train.py para entrenar.")
            self.modo_demo = True
            return

        try:
            print(f"[Detector] Cargando modelo desde {RUTA_MODELO}...")
            self.modelo = YOLO(str(RUTA_MODELO))
            print("[Detector] Modelo cargado correctamente.")
        except Exception as e:
            print(f"[Detector] Error al cargar modelo: {e}")
            print("[Detector] Modo DEMO activado.")
            self.modo_demo = True

    # ── Analizar un frame ──────────────────────────────────────────────────────

    def analizar(self, frame_base64: str, crop_type: str = "fresa") -> dict:
        """
        Analiza un frame y devuelve las detecciones encontradas.

        Args:
            frame_base64: Imagen JPEG codificada en base64
            crop_type:    Tipo de cultivo ('fresa' o 'tomate')

        Returns:
            dict con 'detecciones' (lista) e 'imagen_url' (None por ahora)
        """
        inicio = time.time()

        # Decodificar base64 a imagen OpenCV
        imagen = self._decodificar_frame(frame_base64)
        if imagen is None:
            return {"detecciones": [], "imagen_url": None}

        # Usar modelo real o modo demo según disponibilidad
        if self.modo_demo:
            detecciones = self._analizar_demo(imagen, crop_type)
        else:
            detecciones = self._analizar_modelo(imagen, crop_type)

        tiempo_ms = round((time.time() - inicio) * 1000, 1)
        print(f"[Detector] {len(detecciones)} detección(es) en {tiempo_ms}ms — modo {'DEMO' if self.modo_demo else 'MODELO'}")

        return {
            "detecciones": detecciones,
            "imagen_url":  None,  # En el futuro: guardar el frame anotado en Supabase Storage
        }

    # ── Decodificar frame base64 ───────────────────────────────────────────────

    def _decodificar_frame(self, frame_base64: str):
        """
        Convierte un string base64 a una imagen numpy que OpenCV puede procesar.

        El proceso es:
        base64 string → bytes → array numpy → imagen BGR de OpenCV
        """
        try:
            # Decodificar base64 a bytes
            imagen_bytes = base64.b64decode(frame_base64)

            # Convertir bytes a array numpy
            # np.frombuffer interpreta los bytes como un array 1D
            array = np.frombuffer(imagen_bytes, dtype=np.uint8)

            # imdecode convierte el array 1D a imagen 2D (alto x ancho x canales)
            # IMREAD_COLOR carga en formato BGR (Blue, Green, Red) — el formato de OpenCV
            imagen = cv2.imdecode(array, cv2.IMREAD_COLOR)

            if imagen is None:
                print("[Detector] Error: imdecode devolvió None — frame inválido")
                return None

            return imagen

        except Exception as e:
            print(f"[Detector] Error al decodificar frame: {e}")
            return None

    # ── Análisis con modelo YOLOv8 real ───────────────────────────────────────

    def _analizar_modelo(self, imagen, crop_type: str) -> list:
        """
        Corre la inferencia real con YOLOv8.
        Solo se ejecuta cuando el modelo .pt está disponible.
        """
        try:
            # YOLOv8 acepta imágenes numpy directamente
            # conf: solo devuelve detecciones con confianza >= CONFIANZA_MINIMA
            # verbose: False para no imprimir resultados en consola en cada frame
            resultados = self.modelo.predict(
                source=imagen,
                conf=CONFIANZA_MINIMA,
                verbose=False,
            )

            detecciones = []

            # resultados[0] contiene las detecciones del primer (y único) frame
            for box in resultados[0].boxes:
                # box.cls[0]: índice de la clase detectada
                # box.conf[0]: confianza de la detección
                # box.xywhn[0]: coordenadas normalizadas (centro_x, centro_y, ancho, alto)
                #               normalizadas significa de 0.0 a 1.0 relativo al tamaño de la imagen

                clase_idx  = int(box.cls[0])
                confianza  = float(box.conf[0])
                coords     = box.xywhn[0].tolist()  # [cx, cy, w, h] normalizados

                # Obtener nombre de la clase desde el modelo
                nombre_clase = resultados[0].names[clase_idx]

                # Ignorar detecciones de "sana" — solo nos interesan enfermedades
                if nombre_clase == "sana":
                    continue

                detecciones.append({
                    "label":      nombre_clase,
                    "confidence": round(confianza, 4),
                    "x":          round(coords[0], 4),  # Centro X normalizado
                    "y":          round(coords[1], 4),  # Centro Y normalizado
                    "width":      round(coords[2], 4),  # Ancho normalizado
                    "height":     round(coords[3], 4),  # Alto normalizado
                })

            return detecciones

        except Exception as e:
            print(f"[Detector] Error durante inferencia: {e}")
            return []

    # ── Análisis en modo demo ──────────────────────────────────────────────────
    # Genera detecciones simuladas para poder desarrollar y probar
    # el dashboard sin necesitar el modelo entrenado.
    #
    # ¿Por qué no simplemente no devolver nada?
    # Porque así puedes ver cómo se ven los rectángulos en el video,
    # probar que el WebSocket funciona, y que Supabase guarda correctamente
    # — todo sin haber entrenado el modelo todavía.

    def _analizar_demo(self, imagen, crop_type: str) -> list:
        """
        Devuelve detecciones aleatorias para desarrollo y demostración.
        Simula el comportamiento real del modelo con probabilidades realistas.
        """
        # Solo detectar algo el 15% de los frames analizados
        # (en un campo sano la mayoría de frames no tienen enfermedad)
        if random.random() > 0.15:
            return []

        # Obtener enfermedades válidas para este cultivo
        enfermedades_cultivo = [
            e for e in CLASES.get(crop_type, CLASES["fresa"])
            if e != "sana"
        ]

        # Número aleatorio de detecciones: 1 o 2
        n = random.randint(1, 2)
        detecciones = []

        for _ in range(n):
            detecciones.append({
                "label":      random.choice(enfermedades_cultivo),
                "confidence": round(random.uniform(0.75, 0.97), 4),
                # Posición aleatoria en el frame (valores normalizados)
                "x":          round(random.uniform(0.2, 0.8), 4),
                "y":          round(random.uniform(0.2, 0.8), 4),
                "width":      round(random.uniform(0.1, 0.2), 4),
                "height":     round(random.uniform(0.1, 0.2), 4),
            })

        return detecciones

    # ── Información del detector ───────────────────────────────────────────────

    def obtener_info(self) -> dict:
        """Devuelve información sobre el estado actual del detector."""
        return {
            "modo":           "demo" if self.modo_demo else "modelo",
            "modelo_cargado": self.modelo is not None,
            "ruta_modelo":    str(RUTA_MODELO),
            "clases":         CLASES,
            "confianza_min":  CONFIANZA_MINIMA,
        }