# ─── Agro Hawk · train.py ─────────────────────────────────────────────────────
#
# Script para entrenar el modelo YOLOv8 con el dataset Plant Village.
#
# ¿Qué es Plant Village?
# Es un dataset público de 50,000+ imágenes de hojas de plantas
# con y sin enfermedades, creado por Penn State University.
# Incluye imágenes de fresa y tomate con las enfermedades que necesitamos.
# Dataset: https://www.kaggle.com/datasets/emmarex/plantdisease
#
# ¿Qué es transfer learning?
# En lugar de entrenar un modelo desde cero (lo cual requeriría millones
# de imágenes y semanas de cómputo), tomamos YOLOv8 que ya sabe detectar
# objetos en general, y lo "afinamos" con nuestras imágenes específicas.
# Es como contratar a alguien que ya sabe conducir y enseñarle las calles
# de tu ciudad — mucho más rápido que enseñarle a conducir desde cero.
#
# Pasos para entrenar:
#   1. Descargar Plant Village desde Kaggle
#   2. Correr este script: python train.py
#   3. El modelo se guarda en modelo/agro_hawk.pt
#   4. Reiniciar app.py — lo cargará automáticamente
# ──────────────────────────────────────────────────────────────────────────────

import os
import shutil
import random
from pathlib import Path

# ── Verificar dependencias ────────────────────────────────────────────────────
try:
    from ultralytics import YOLO
    import yaml
    from PIL import Image
    import numpy as np
except ImportError as e:
    print(f"Error: {e}")
    print("Instala las dependencias con: pip install -r requirements.txt")
    exit(1)

# ── Configuración del entrenamiento ───────────────────────────────────────────

# Directorio donde están las imágenes de Plant Village descargadas de Kaggle
# Estructura esperada:
# plant_village/
#   ├── Strawberry___Botrytis_Leaf_Blight/   (imágenes de Botrytis en fresa)
#   ├── Strawberry___healthy/                (imágenes de fresa sana)
#   ├── Tomato___Late_blight/                (imágenes de tizón tardío)
#   └── ...
RUTA_DATASET_ORIGEN = Path("plant_village")

# Directorio donde se organizará el dataset para YOLOv8
RUTA_DATASET_YOLO   = Path("dataset_yolo")

# Directorio donde se guardará el modelo entrenado
RUTA_MODELO         = Path("modelo")

# Épocas de entrenamiento
# Más épocas = mejor modelo pero más tiempo
# 50 épocas es un buen balance para este proyecto
EPOCAS = 50

# Tamaño de imagen para entrenamiento
# 416 es el estándar para YOLOv8 — buena precisión y velocidad
TAMANO_IMAGEN = 416

# Tamaño del batch — cuántas imágenes procesa a la vez
# Reducir a 8 o 4 si tu computadora tiene poca RAM
BATCH_SIZE = 16

# Porcentaje de imágenes para validación (el resto es para entrenamiento)
SPLIT_VALIDACION = 0.2

# ── Mapeo de carpetas de Plant Village a nuestras clases ─────────────────────
# Plant Village usa nombres largos en inglés con guiones bajos.
# Aquí los mapeamos a nuestros nombres de clase en español.
MAPEO_CLASES = {
    # Fresa
    "Strawberry___Botrytis_Leaf_Blight": "botrytis",
    "Strawberry___Leaf_scorch":          "oidio",        # Aproximación
    "Strawberry___healthy":              "sana",

    # Tomate
    "Tomato___Late_blight":              "tizon_tardio",
    "Tomato___Tomato_mosaic_virus":      "fusarium",     # Aproximación
    "Tomato___Bacterial_spot":           "mancha_bacteriana",
    "Tomato___healthy":                  "sana",
}

# Índice numérico de cada clase (YOLOv8 requiere números, no strings)
CLASES_IDX = {
    "botrytis":           0,
    "oidio":              1,
    "antracnosis":        2,
    "mancha_angular":     3,
    "tizon_tardio":       4,
    "fusarium":           5,
    "mosca_blanca":       6,
    "mancha_bacteriana":  7,
    "sana":               8,
}


# ── Funciones de preparación del dataset ──────────────────────────────────────

def preparar_dataset():
    """
    Organiza las imágenes de Plant Village en la estructura que YOLOv8 espera:

    dataset_yolo/
      ├── images/
      │   ├── train/   <- 80% de las imágenes
      │   └── val/     <- 20% de las imágenes
      └── labels/
          ├── train/   <- archivos .txt con las coordenadas de cada objeto
          └── val/
    """
    print("[Train] Preparando dataset...")

    # Verificar que existe el dataset de Plant Village
    if not RUTA_DATASET_ORIGEN.exists():
        print(f"[Train] ERROR: No se encontró {RUTA_DATASET_ORIGEN}/")
        print("[Train] Descarga Plant Village de:")
        print("        https://www.kaggle.com/datasets/emmarex/plantdisease")
        print("[Train] Descomprime y renombra la carpeta a 'plant_village'")
        return False

    # Crear estructura de directorios para YOLOv8
    for split in ["train", "val"]:
        (RUTA_DATASET_YOLO / "images" / split).mkdir(parents=True, exist_ok=True)
        (RUTA_DATASET_YOLO / "labels" / split).mkdir(parents=True, exist_ok=True)

    total_imagenes = 0

    # Procesar cada carpeta del dataset
    for carpeta_origen, nombre_clase in MAPEO_CLASES.items():
        ruta_carpeta = RUTA_DATASET_ORIGEN / carpeta_origen

        if not ruta_carpeta.exists():
            print(f"[Train] Carpeta no encontrada: {carpeta_origen} — omitiendo")
            continue

        # Obtener todas las imágenes de esta clase
        imagenes = list(ruta_carpeta.glob("*.jpg")) + list(ruta_carpeta.glob("*.JPG"))

        if not imagenes:
            print(f"[Train] Sin imágenes en {carpeta_origen} — omitiendo")
            continue

        # Mezclar para distribución aleatoria
        random.shuffle(imagenes)

        # Dividir en train y val
        n_val   = int(len(imagenes) * SPLIT_VALIDACION)
        splits  = {
            "val":   imagenes[:n_val],
            "train": imagenes[n_val:],
        }

        clase_idx = CLASES_IDX[nombre_clase]

        for split, archivos in splits.items():
            for img_path in archivos:
                # Copiar imagen
                destino_img = RUTA_DATASET_YOLO / "images" / split / img_path.name
                shutil.copy2(img_path, destino_img)

                # Crear archivo de etiqueta .txt
                # YOLOv8 espera un archivo .txt por imagen con el formato:
                # clase_idx cx cy ancho alto  (todos normalizados 0-1)
                # Como son imágenes de clasificación (no detección con bounding boxes),
                # usamos el frame completo como bounding box
                destino_label = RUTA_DATASET_YOLO / "labels" / split / (img_path.stem + ".txt")
                with open(destino_label, "w") as f:
                    # cx=0.5 cy=0.5 w=1.0 h=1.0 = objeto ocupa toda la imagen
                    f.write(f"{clase_idx} 0.5 0.5 1.0 1.0\n")

                total_imagenes += 1

        print(f"[Train] {nombre_clase}: {len(imagenes)} imágenes procesadas")

    print(f"[Train] Dataset listo. Total: {total_imagenes} imágenes")
    return True


def crear_yaml_dataset():
    """
    Crea el archivo de configuración YAML que YOLOv8 necesita para saber
    dónde están las imágenes y cuáles son las clases.
    """
    config = {
        "path":  str(RUTA_DATASET_YOLO.absolute()),
        "train": "images/train",
        "val":   "images/val",
        "nc":    len(CLASES_IDX),        # Número de clases
        "names": list(CLASES_IDX.keys()) # Nombres de las clases en orden
    }

    ruta_yaml = RUTA_DATASET_YOLO / "dataset.yaml"
    with open(ruta_yaml, "w") as f:
        yaml.dump(config, f, default_flow_style=False, allow_unicode=True)

    print(f"[Train] Configuración guardada en {ruta_yaml}")
    return ruta_yaml


def entrenar():
    """
    Entrena el modelo YOLOv8 con transfer learning.
    Usa yolov8n.pt (nano) como base — el más pequeño y rápido,
    ideal para correr en una laptop sin GPU dedicada.
    """
    print("[Train] Iniciando entrenamiento...")
    print(f"[Train] Épocas: {EPOCAS} | Imagen: {TAMANO_IMAGEN}px | Batch: {BATCH_SIZE}")

    # Cargar el modelo base YOLOv8 nano
    # yolov8n.pt se descarga automáticamente de internet la primera vez
    # Opciones por tamaño (mayor = más preciso pero más lento):
    # yolov8n.pt (nano) → yolov8s.pt → yolov8m.pt → yolov8l.pt → yolov8x.pt
    modelo = YOLO("yolov8n.pt")

    ruta_yaml = RUTA_DATASET_YOLO / "dataset.yaml"

    # Entrenar
    resultado = modelo.train(
        data=str(ruta_yaml),
        epochs=EPOCAS,
        imgsz=TAMANO_IMAGEN,
        batch=BATCH_SIZE,
        name="agro_hawk",       # Nombre del experimento
        project="runs",         # Carpeta donde guarda los resultados
        patience=15,            # Detener si no mejora en 15 épocas (early stopping)
        save=True,              # Guardar el mejor modelo
        plots=True,             # Generar gráficas de métricas
        verbose=True,
    )

    # Copiar el mejor modelo al directorio del proyecto
    RUTA_MODELO.mkdir(exist_ok=True)
    mejor_modelo = Path("runs") / "agro_hawk" / "weights" / "best.pt"

    if mejor_modelo.exists():
        destino = RUTA_MODELO / "agro_hawk.pt"
        shutil.copy2(mejor_modelo, destino)
        print(f"\n[Train] ✓ Modelo guardado en {destino}")
        print("[Train] Reinicia app.py para cargarlo automáticamente")
    else:
        print("[Train] ERROR: No se encontró el modelo entrenado")

    return resultado


# ── Punto de entrada ──────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("""
╔══════════════════════════════════════════════════╗
║        Agro Hawk · Entrenamiento YOLOv8          ║
╚══════════════════════════════════════════════════╝

REQUISITOS ANTES DE CORRER ESTE SCRIPT:
  1. Tener instaladas las dependencias:
     pip install -r requirements.txt

  2. Descargar Plant Village de Kaggle:
     https://www.kaggle.com/datasets/emmarex/plantdisease
     Descomprime y renombra la carpeta a 'plant_village'
     Colócala en la misma carpeta que este script.

  3. Tiempo estimado de entrenamiento:
     Sin GPU (CPU): 2-4 horas para 50 épocas
     Con GPU NVIDIA: 15-30 minutos
    """)

    confirmar = input("¿Continuar? (s/n): ").strip().lower()
    if confirmar != "s":
        print("Entrenamiento cancelado.")
        exit(0)

    # Paso 1: Preparar el dataset
    if not preparar_dataset():
        exit(1)

    # Paso 2: Crear configuración YAML
    crear_yaml_dataset()

    # Paso 3: Entrenar
    entrenar()