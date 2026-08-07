# Documentación Técnica — Agro Hawk

> Este documento es para desarrolladores y técnicos.
> Si eres agricultor o usuario final, consulta el [Manual de Usuario](./manual-usuario.md).
> Si tienes un problema, lee primero la sección [Errores comunes](#errores-comunes) antes de preguntar.

---

## Índice

1. [Arquitectura del sistema](#arquitectura-del-sistema)
2. [Requisitos](#requisitos)
3. [Instalación](#instalación)
4. [Configuración](#configuración)
5. [Levantar el sistema](#levantar-el-sistema)
6. [Estructura del código](#estructura-del-código)
7. [Base de datos](#base-de-datos)
8. [API REST](#api-rest)
9. [WebSocket — eventos en tiempo real](#websocket--eventos-en-tiempo-real)
10. [Modelo de IA](#modelo-de-ia)
11. [Hardware — ESP32](#hardware--esp32)
12. [Decisiones de diseño](#decisiones-de-diseño)
13. [Errores comunes](#errores-comunes)
14. [Cómo contribuir](#cómo-contribuir)

---

## Arquitectura del sistema

Agro Hawk está dividido en 4 capas independientes que se comunican entre sí:

```
[Hardware]          [IA]              [Backend]         [Frontend]
ESP32 sensores  →   Python/Flask  ←→  Node.js/WS   ←→  Dashboard Web
ESP32-CAM       →   YOLOv8            Express           HTML/CSS/JS
Dron Ourlife    →                     Supabase
```

### Flujo de datos completo

```
1. El dron transmite video por WiFi
2. streamService.js captura los frames JPEG
3. Cada 10 frames se envían a Flask (Python) para análisis
4. YOLOv8 detecta enfermedades y devuelve coordenadas
5. Las detecciones se guardan en Supabase
6. El WebSocket emite la detección al dashboard en tiempo real
7. detectionOverlay.js dibuja el rectángulo sobre el video

En paralelo:
- El ESP32 envía lecturas de sensores cada 5 segundos
- sensorPanel.js actualiza los valores en pantalla
- Si los valores superan límites, cambian de color (alerta)
```

### ¿Por qué esta separación?

Cada capa puede fallar sin derribar las demás:
- Si el modelo de IA falla, el video sigue mostrándose
- Si el ESP32 pierde WiFi, el vuelo continúa
- Si el frontend se cierra, el backend sigue grabando datos

---

## Requisitos

### Software

| Herramienta | Versión mínima | Para qué |
|---|---|---|
| Node.js | 18.x | Backend |
| npm | 9.x | Gestor de paquetes JS |
| Python | 3.10+ | Modelo de IA |
| pip | 23.x | Gestor de paquetes Python |
| Arduino IDE | 2.x | Programar el ESP32 |
| Git | 2.x | Control de versiones |

### Cuentas necesarias

- [Supabase](https://supabase.com) — base de datos y autenticación (plan gratuito)
- [GitHub](https://github.com) — repositorio del código
- [Kaggle](https://kaggle.com) — para descargar el dataset Plant Village (entrenamiento)

### Hardware

| Componente | Cantidad | Para qué | Estado |
|---|---|---|---|
| Dron Ourlife M10 | 1 | Vuelo y cámara principal | ✅ Adquirido |
| ESP32 DevKit V1 | 1 | Base de control | ✅ Adquirido |
| Sensor DHT11 | 1 | Temperatura y humedad del aire | ✅ Adquirido |
| Sensor YL-38 | 1 | Humedad del suelo | ✅ Adquirido |
| Sensor MH Rain | 1 | Detección de lluvia | ✅ Adquirido |
| GY-68 (BMP085) | 1 | Presión atmosférica + respaldo de temperatura | ✅ Adquirido |
| GY-273 (HMC5883L) | 1 | Orientación/brújula | ✅ Adquirido |
| ESP32-CAM | 1 | Cámara alternativa (plan B) | ⏳ Pendiente |
| Anemómetro | 1 | Velocidad del viento | ⏳ Pendiente — el sistema envía `velocidad_viento: 0` fijo mientras tanto |
| GPS NEO-M8N | 1 | Georreferenciación (Fase 2) | ⏳ Pendiente |

## Instalación

### 1. Clonar el repositorio

```bash
git clone https://github.com/ElcapiD12/agro-hawk.git
cd agro-hawk
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env
# Editar .env con tus credenciales (ver sección Configuración)
```

### 3. Modelo de IA

```bash
cd ai-model
pip install flask flask-cors opencv-python numpy

# Para entrenamiento real (opcional, pesa ~2GB):
pip install ultralytics Pillow PyYAML
```

> **Nota:** Sin `ultralytics` el sistema corre en **modo demo** automáticamente.
> El modo demo genera detecciones simuladas — útil para desarrollar sin el modelo entrenado.

### 4. Frontend

No requiere instalación. Solo abrir `frontend/index.html` con Live Server de VS Code.

---

## Configuración

### Variables de entorno — Backend (`backend/.env`)

```env
# Puerto del servidor
PORT=3000

# Supabase — obtener en Settings → API
SUPABASE_URL=https://tu-proyecto.supabase.co
SUPABASE_SERVICE_KEY=eyJhbGci...   # service_role key (secreta)

# Modelo de IA
INFERENCE_URL=http://localhost:5000/detect

# Clave para el ESP32 (inventar una clave segura)
SENSOR_API_KEY=agro-hawk-sensor-key-2024
```

> ⚠️ **NUNCA** subas el `.env` a GitHub. Ya está en `.gitignore`.
> La `SUPABASE_SERVICE_KEY` tiene acceso total a tu base de datos.

### Variables del Frontend (`frontend/index.html`)

```javascript
window.SUPABASE_URL      = "https://tu-proyecto.supabase.co";
window.SUPABASE_ANON_KEY = "eyJhbGci...";  // anon/public key (pública, segura)
window.BACKEND_URL       = "http://localhost:3000";
```

> La `SUPABASE_ANON_KEY` es pública — puede estar en el frontend sin problema.
> Es diferente a la `SUPABASE_SERVICE_KEY` del backend.

### Supabase — crear las tablas

1. Ir a **SQL Editor** en tu proyecto de Supabase
2. Copiar y ejecutar el SQL completo del [README](../README.md#2-configurar-supabase)
3. Crear el primer usuario admin:

```sql
-- Primero crear el usuario en Authentication → Users
-- Luego insertar su perfil con el UUID que aparece en Auth
insert into usuarios (id, nombre, email, rol)
values (
  'uuid-del-usuario',
  'Tu nombre',
  'tu@email.com',
  'admin'
);
```

---

## Levantar el sistema

Necesitas **3 terminales** abiertas simultáneamente:

```bash
# Terminal 1 — Modelo de IA (arranca primero)
cd ai-model
python app.py
# Debe mostrar: "Agro Hawk AI Server · http://localhost:5000"

# Terminal 2 — Backend
cd backend
npm run dev
# Debe mostrar: "Agro Hawk API · http://localhost:3000"

# Terminal 3 — Frontend
# Abrir frontend/index.html con Live Server de VS Code
# Clic derecho sobre index.html → Open with Live Server
```

### Verificar que todo está corriendo

```
http://localhost:5000/health  →  {"ok": true, "modo": "demo"}
http://localhost:3000/api/health  →  {"ok": true}
http://localhost:5500  →  Pantalla de login de Agro Hawk
```

---

## Estructura del código

```
├── backend/
│   ├── config/
│   │   └── constants.js
│   ├── controllers/
│   │   └── reportesController.js  # Generación de reporte (ruta alterna, no usada en el flujo principal)
│   ├── middlewares/
│   │   └── auth.js
│   ├── routes/
│   │   ├── vuelos.js          # POST / GET / PATCH vuelos — conecta el motor agronómico al finalizar
│   │   ├── sensores.js        # POST lecturas, precheck de condiciones, polling de vuelo activo
│   │   ├── reportes.js        # GET reportes, PATCH revisar
│   │   ├── zonas.js           # GET / POST zonas
│   │   └── alertas.js         # Alertas ambientales (viento, humedad, temperatura, lluvia)
│   ├── services/
│   │   ├── supabaseService.js # Único punto de acceso a la DB
│   │   ├── streamService.js   # Captura y parseo del stream MJPEG
│   │   ├── aiService.js       # Comunicación con Flask/YOLOv8
│   │   └── agronomyService.js # Motor de prescripción MIP: tendencia + perfil por enfermedad + sensores
│   └── server.js
│
├── frontend/
│   ├── css/
│   │   └── styles.css         # Variables CSS al inicio = todo el tema
│   ├── js/
│   │   ├── app.js             # Coordinador — STATE global aquí
│   │   ├── api.js             # Todos los fetch() aquí, nowhere else
│   │   ├── websocket.js       # Reconexión automática, ping cada 30s
│   │   ├── videoFeed.js       # Frames base64 → <img>
│   │   ├── sensorPanel.js     # Actualiza valores + alertas de color
│   │   ├── detectionOverlay.js# Canvas sobre el video, requestAnimationFrame
│   │   └── reportModule.js    # Tarjeta por zona: acción primero, causa raíz y confianza colapsables
│   └── index.html             # CDN Supabase aquí, variables de config aquí
│
├── ai-model/
│   ├── detector.py            # Clase Detector, modo demo automático
│   ├── app.py                 # Servidor Flask, 3 endpoints
│   ├── train.py               # Entrenamiento con Plant Village
│   └── requirements.txt
│
├── hardware/
│   └── base-station/
│       └── main.ino           # ESP32: sensores → POST al backend cada 5s
│
└── docs/                      # Estás aquí
    ├── tecnica.md             # Este archivo
    ├── decisiones.md          # Por qué elegimos cada tecnología
    ├── errores-comunes.md     # Problemas frecuentes y soluciones
    └── manual-usuario.md      # Guía para el agricultor

    
| Motor agronómico con tendencia + fases MIP | Recomendación fija por enfermedad | Un mismo diagnóstico requiere respuesta distinta según si empeora o mejora; tratamiento correcto según tipo de patógeno (hongo/insecto/suelo) |
```

---

## Base de datos

### Diagrama de relaciones

```
usuarios
  └── zonas (created_by)
  └── vuelos (piloto_id)
  └── reportes (generado_por)

zonas
  └── vuelos (zona_id)

vuelos
  └── detecciones (vuelo_id)
  └── lecturas_sensores (vuelo_id)
  └── waypoints (vuelo_id)  ← Fase 2
  └── reportes (vuelo_id)
```

### Tabla: vuelos

| Campo | Tipo | Descripción |
|---|---|---|
| `estado` | text | `activo` / `completado` / `abortado` |
| `modo` | text | `manual` (Fase 1) / `autonomo` (Fase 2) |
| `crop_type` | text | `fresa` / `tomate` |

### Tabla: detecciones

| Campo | Tipo | Descripción |
|---|---|---|
| `confianza` | float | 0.0 a 1.0 — qué tan seguro está el modelo |
| `coord_x` | float | Centro X normalizado (0.0 a 1.0) |
| `coord_y` | float | Centro Y normalizado (0.0 a 1.0) |

> Las coordenadas son proporcionales al tamaño del frame, no en píxeles absolutos.
> El frontend las convierte a píxeles multiplicando por el ancho/alto del canvas.

---

## API REST

Todas las rutas protegidas requieren el header:
```
Authorization: Bearer <token-jwt-de-supabase>
```

La ruta `/api/sensores` usa una API Key diferente:
```
x-sensor-key: <SENSOR_API_KEY del .env>
```

### Referencia completa

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/api/health` | No | Estado del servidor |
| POST | `/api/vuelos` | JWT | Iniciar vuelo |
| GET | `/api/vuelos` | JWT | Listar vuelos |
| PATCH | `/api/vuelos/:id/finalizar` | JWT | Finalizar + genera reporte |
| PATCH | `/api/vuelos/:id/abortar` | JWT | Abortar vuelo |
| GET | `/api/vuelos/:id/detecciones` | JWT | Detecciones de un vuelo |
| POST | `/api/sensores` | API Key | ESP32 envía lectura |
| GET | `/api/sensores/ultima/:id` | JWT | Última lectura de sensores |
| GET | `/api/reportes` | JWT | Listar reportes |
| GET | `/api/reportes/:id` | JWT | Detalle completo |
| PATCH | `/api/reportes/:id/revisar` | JWT + Admin | Marcar revisado |
| GET | `/api/zonas` | JWT | Listar zonas |
| POST | `/api/zonas` | JWT + Admin | Crear zona |
| GET | `/api/zonas/:id/historial` | JWT | Historial de vuelos |
| GET | `/api/sensores/vuelo-activo` | API Key | ESP32 consulta si hay vuelo activo (polling cada 4s) |
| GET | `/api/sensores/condiciones` | JWT | Precheck de condiciones de vuelo antes de despegar |

---

## WebSocket — eventos en tiempo real

Conexión: `ws://localhost:3000`

### Eventos que el servidor envía al cliente

```javascript
// Frame de video
{ tipo: 'frame', frame: 'base64...', source: 'drone'|'esp32', frameNum: 42 }

// Lectura de sensores
{ tipo: 'sensor', data: { temperatura: 22.4, humedad_aire: 84, ... } }

// Detección de enfermedad
{ tipo: 'detecciones', data: [{ enfermedad: 'botrytis', confianza: 0.89, ... }] }

// Conexión establecida
{ tipo: 'bienvenida', mensaje: 'Conectado a Agro Hawk' }
```

### Eventos que el cliente envía al servidor

```javascript
// Ping para mantener conexión viva
{ tipo: 'ping' }

// Analizar un frame manualmente
{ tipo: 'analizar_frame', frame: 'base64...', vuelo_id: 'uuid', crop_type: 'fresa' }
```

---

## Modelo de IA

### Modos de operación

**Modo demo** (sin modelo entrenado):
- Se activa automáticamente si no existe `ai-model/modelo/agro_hawk.pt`
- Genera detecciones aleatorias con probabilidad del 15% por frame
- Útil para desarrollar el dashboard sin necesitar el modelo

**Modo real** (con modelo entrenado):
- Requiere ejecutar `train.py` previamente
- Carga `agro_hawk.pt` al iniciar Flask
- Corre inferencia real con YOLOv8 nano

### Entrenar el modelo

```bash
# 1. Descargar Plant Village de Kaggle
# https://www.kaggle.com/datasets/emmarex/plantdisease
# Descomprimir como: ai-model/plant_village/

# 2. Instalar dependencias de entrenamiento
pip install ultralytics Pillow PyYAML

# 3. Entrenar (tarda 2-4 horas en CPU, 15-30 min con GPU)
cd ai-model
python train.py

# 4. El modelo se guarda automáticamente en:
# ai-model/modelo/agro_hawk.pt

# 5. Reiniciar Flask para cargarlo
```

### Enfermedades detectadas

| Clase | Cultivo | Condición de riesgo |
|---|---|---|
| `botrytis` | Fresa | Humedad > 80% + temp 15-25°C |
| `oidio` | Fresa | Temp > 25°C + humedad baja |
| `antracnosis` | Fresa | Lluvia + temperatura alta |
| `mancha_angular` | Fresa | Humedad excesiva |
| `tizon_tardio` | Tomate | Humedad alta + temp fresca |
| `fusarium` | Tomate | Suelo húmedo, mal drenaje |
| `mosca_blanca` | Tomate | Temperatura alta |
| `mancha_bacteriana` | Tomate | Lluvia + viento |

---

## Hardware — ESP32

### Pines utilizados

| Pin | Sensor | Tipo de señal |
|---|---|---|
| GPIO 4 | DHT11 | Digital |
| GPIO 34 | YL-38 (humedad suelo) | Analógico |
| GPIO 35 | MH Rain (lluvia) | Analógico |
| I2C 21/22 | GY-68 (BMP085) — presión | I2C |
| I2C 21/22 | GY-273 (HMC5883L) — brújula | I2C |

> El anemómetro está pendiente de adquisición — no tiene pin asignado todavía. El campo `velocidad_viento` se envía fijo en `0` mientras tanto.

### Configurar el ESP32

1. Abrir el `.ino` de la base de control en Arduino IDE
2. Instalar librerías: `DHT sensor library` (Adafruit), `Adafruit Unified Sensor`, `Adafruit BMP085 Unified`, `Adafruit HMC5883 Unified`, `ArduinoJson`
3. Cambiar las credenciales WiFi y la IP del backend:
```cpp
const char* WIFI_SSID     = "TU_RED_WIFI";
const char* WIFI_PASSWORD = "TU_PASSWORD";
const char* IP_BACKEND    = "192.168.x.x"; // IP fija de la laptop del backend
```
4. **No se requiere asignar el `vuelo_id` manualmente.** El firmware lo detecta solo: cada 4 segundos consulta `GET /api/sensores/vuelo-activo` y se sincroniza automáticamente con el vuelo activo en la base de datos, sin intervención del operador.
5. El envío de lecturas ocurre cada 5 segundos, con o sin vuelo activo — esto es necesario para que el precheck de condiciones de vuelo (`GET /api/sensores/condiciones`) tenga datos frescos antes de despegar.
6. Chequeo de lluvia independiente cada 250ms, con alerta y aborto automático de vuelo si se detecta lluvia mientras hay un vuelo en curso.

## Decisiones de diseño

Ver archivo completo: [decisiones.md](./decisiones.md)

Resumen:

| Decisión | Alternativa descartada | Razón |
|---|---|---|
| Node.js para backend | Python/FastAPI | Equipo ya conocía JS, WebSockets nativos |
| Python separado para IA | Node.js con tensorflow.js | Ecosistema ML vive en Python |
| Supabase | Firebase, PostgreSQL propio | Auth + DB + RLS en un servicio gratuito |
| YOLOv8 nano | Modelos más grandes | Debe correr en CPU sin GPU dedicada |
| Modo demo en detector | Sin modo demo | Desarrollo paralelo sin bloqueos |
| ESP32-CAM como plan B | Solo dron original | Protocolo del Ourlife M10 es cerrado |

---

## Errores comunes

Ver archivo completo: [errores-comunes.md](./errores-comunes.md)

### Los más frecuentes

**`Cannot coerce the result to a single JSON object`**
El usuario autenticado no tiene registro en la tabla `usuarios`.
```sql
insert into usuarios (id, nombre, email, rol)
values ('uuid-de-auth', 'Nombre', 'email@ejemplo.com', 'admin');
```

**`Multiple GoTrueClient instances`**
Se están creando dos clientes de Supabase. No es un error fatal pero
indica que `api.js` está creando un cliente propio en lugar de usar
el de `app.js`. Usar `window._supabaseClient` en `obtenerPerfilUsuario`.

**`ModuleNotFoundError: No module named 'flask'`**
```bash
pip install flask flask-cors opencv-python numpy
```

**El dashboard muestra vistas en blanco**
La función `_cambiarVista` debe quitar la clase `hidden` además de
agregar `active`. Ver corrección en `app.js`.

**Supabase pausado**
Los proyectos gratuitos se pausan después de 1 semana de inactividad.
Ir a supabase.com/dashboard → Resume project.

---

## Cómo contribuir

### Flujo de trabajo con Git

```bash
# Nunca trabajar directo en main
git checkout develop
git checkout -b feature/nombre-del-feature

# Hacer cambios...
git add .
git commit -m "feat: descripción clara del cambio"
git push origin feature/nombre-del-feature

# Abrir Pull Request hacia develop en GitHub
```

### Convención de commits

| Prefijo | Cuándo usarlo |
|---|---|
| `feat:` | Nueva funcionalidad |
| `fix:` | Corrección de bug |
| `docs:` | Cambios en documentación |
| `refactor:` | Mejora de código sin cambiar comportamiento |
| `test:` | Agregar o modificar pruebas |

### Agregar a esta documentación

Cuando encuentres un error nuevo y lo resuelvas:
1. Abre `docs/errores-comunes.md`
2. Agrega el error con su solución siguiendo el formato existente
3. Haz commit: `docs: agrega error X a errores comunes`

---

*Última actualización: Junio 2026 — Diego Emanuel Guerrero Ramírez*
