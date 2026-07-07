# ⬡ AGRO HAWK
### Sistema Inteligente de Monitoreo Agrícola con Dron

> Proyecto integrador desarrollado por estudiantes de la **Universidad Tecnológica Metropolitana de Aguascalientes (UTMa)** para el concurso nacional universitario.

---

## 🌿 ¿Qué es Agro Hawk?

Agro Hawk es un sistema de monitoreo agrícola que combina un dron con visión artificial e inteligencia artificial para detectar enfermedades en cultivos de **fresa y tomate** en tiempo real.

El sistema captura video aéreo del cultivo, analiza cada frame con un modelo YOLOv8 entrenado específicamente para detectar enfermedades, y muestra los resultados en un dashboard web en tiempo real — junto con datos ambientales de una estación base en campo.

---
👥 Equipo
Integrante                 Carrera                             Rol

Diego Emanuel        Desarrollo de Software     Arquitectura, Backend, Frontend, IA
Guerrero Ramírez 

Eric Giobanni        Mecatrónica                Hardware, base de control, integración física
Lara Aguirre

Brandon de Jesús    Electromovilidad           Sistema eléctrico, gestión de energía
Regalado Piña

Alissandra Gutiérrez Nanotecnología             Sensores, marco teórico nanotecnología
Ávila 

Jazmín Esmeralda     Negocios Internacionales    Análisis de mercado, sustentabilidad
Jara de la Cruz

Cristian Daniel      Negocios Internacionales   Viabilidad económica, modelo de negocio
Dimas

## 🏗️ Arquitectura del sistema

```
[Dron Ourlife M10]───────────────────────────┐
[ESP32-CAM (plan B)]                         │ Stream de video
                                             ▼
[Base de control]──── sensores ──────► [Backend Node.js]──── WebSocket ──►[Dashboard Web]
  ESP32 + DHT22                        Express + WS                         HTML/CSS/JS
  FC-28 + anemómetro                        │
  sensor lluvia                             │ HTTP
                                            ▼
                                   [AI Service Python]
                                    Flask + YOLOv8
                                            │
                                            ▼
                                       [Supabase]
                                    Base de datos
```

### Capas del sistema

| Capa | Tecnología | Descripción |
|---|---|---|
| Hardware | ESP32, Arduino | Base de control con sensores ambientales |
| Stream | Ourlife M10 / ESP32-CAM | Captura y transmisión de video |
| Backend | Node.js + Express + WebSocket | API REST y comunicación en tiempo real |
| IA | Python + Flask + YOLOv8 | Detección de enfermedades en imágenes |
| Base de datos | Supabase (PostgreSQL) | Almacenamiento y autenticación |
| Frontend | HTML + CSS + JavaScript | Dashboard de monitoreo |

---

## 📁 Estructura del proyecto

```
agro-hawk/
├── backend/
│   ├── config/
│   │   └── constants.js          # Constantes globales del sistema
│   ├── middlewares/
│   │   └── auth.js               # Autenticación JWT con Supabase
│   ├── routes/
│   │   ├── vuelos.js             # CRUD de vuelos
│   │   ├── sensores.js           # Recepción de lecturas del ESP32
│   │   ├── reportes.js           # Gestión de reportes
│   │   └── zonas.js              # Gestión de zonas de cultivo
│   ├── services/
│   │   ├── supabaseService.js    # Capa de acceso a datos
│   │   ├── streamService.js      # Captura del stream del dron
│   │   └── aiService.js          # Comunicación con el modelo YOLOv8
│   ├── server.js                 # Servidor principal Express + WebSocket
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── css/
│   │   └── styles.css            # Tema industrial verde oscuro
│   ├── js/
│   │   ├── app.js                # Coordinador principal
│   │   ├── api.js                # Peticiones HTTP al backend
│   │   ├── websocket.js          # Conexión en tiempo real
│   │   ├── videoFeed.js          # Renderizado del stream de video
│   │   ├── sensorPanel.js        # Panel de datos ambientales
│   │   ├── detectionOverlay.js   # Overlay de detecciones sobre el video
│   │   └── reportModule.js       # Visualización de reportes
│   └── index.html
├── ai-model/
│   ├── detector.py               # Lógica del modelo YOLOv8
│   ├── app.py                    # Servidor Flask (API del modelo)
│   ├── train.py                  # Entrenamiento con Plant Village
│   └── requirements.txt
└── hardware/
    └── base-station/
        └── main.ino              # Código Arduino para el ESP32
```

---

## 🚀 Instalación y configuración

### Requisitos previos

- Node.js 18+
- Python 3.10+
- Cuenta en [Supabase](https://supabase.com) (gratuita)
- Arduino IDE (para el ESP32)

### 1. Clonar el repositorio

```bash
git clone https://github.com/ElcapiD12/agro-hawk.git
cd agro-hawk
```

### 2. Configurar Supabase

1. Crear un proyecto nuevo en [supabase.com](https://supabase.com)
2. Ir a **SQL Editor** y ejecutar el siguiente SQL para crear las tablas:

```sql
create table usuarios (
  id uuid references auth.users(id) primary key,
  nombre text not null,
  email text unique not null,
  rol text check (rol in ('admin', 'agronomo')) default 'agronomo',
  zona_id uuid,
  created_at timestamptz default now()
);

create table zonas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  crop_type text check (crop_type in ('fresa', 'tomate')),
  hectareas float,
  created_by uuid references usuarios(id)
);

create table vuelos (
  id uuid primary key default gen_random_uuid(),
  zona_id uuid references zonas(id),
  piloto_id uuid references usuarios(id),
  inicio timestamptz default now(),
  fin timestamptz,
  estado text check (estado in ('activo', 'completado', 'abortado')) default 'activo',
  modo text check (modo in ('manual', 'autonomo')) default 'manual',
  crop_type text check (crop_type in ('fresa', 'tomate')),
  bateria_inicio float,
  bateria_fin float
);

create table detecciones (
  id uuid primary key default gen_random_uuid(),
  vuelo_id uuid references vuelos(id) on delete cascade,
  detectado_en timestamptz default now(),
  enfermedad text not null,
  confianza float check (confianza between 0 and 1),
  crop_type text,
  coord_x float,
  coord_y float,
  imagen_url text
);

create table lecturas_sensores (
  id uuid primary key default gen_random_uuid(),
  vuelo_id uuid references vuelos(id) on delete cascade,
  leido_en timestamptz default now(),
  humedad_suelo float,
  humedad_aire float,
  temperatura float,
  velocidad_viento float,
  lluvia boolean default false
);

create table waypoints (
  id uuid primary key default gen_random_uuid(),
  vuelo_id uuid references vuelos(id) on delete cascade,
  orden int not null,
  latitud float not null,
  longitud float not null,
  altitud float default 10,
  ejecutado boolean default false
);

create table reportes (
  id uuid primary key default gen_random_uuid(),
  vuelo_id uuid references vuelos(id),
  generado_por uuid references usuarios(id),
  generado_en timestamptz default now(),
  total_detecciones int default 0,
  porcentaje_afectado float,
  recomendacion text,
  estado text check (estado in ('pendiente', 'revisado')) default 'pendiente'
);

-- Habilitar Row Level Security
alter table vuelos enable row level security;
create policy "agronomo_sus_vuelos" on vuelos
  for select using (
    auth.uid() in (select id from usuarios where rol = 'admin')
    or zona_id in (select zona_id from usuarios where id = auth.uid())
  );
```

3. Ir a **Settings → API** y copiar:
   - `Project URL` → `SUPABASE_URL`
   - `anon public` → `SUPABASE_ANON_KEY`
   - `service_role` → `SUPABASE_SERVICE_KEY`

### 3. Configurar el Backend

```bash
cd backend
npm install
cp .env.example .env
```

Editar `.env` con tus credenciales:

```env
PORT=3000
SUPABASE_URL=https://tu-proyecto.supabase.co
SUPABASE_SERVICE_KEY=tu-service-role-key
INFERENCE_URL=http://localhost:5000/detect
SENSOR_API_KEY=agro-hawk-sensor-key-2024
```

### 4. Configurar el modelo de IA

```bash
cd ai-model
pip install -r requirements.txt
```

> **Nota:** En la primera ejecución el sistema corre en **modo demo** automáticamente — genera detecciones simuladas para poder probar el dashboard sin el modelo entrenado.

Para entrenar el modelo con datos reales:
1. Descargar [Plant Village](https://www.kaggle.com/datasets/emmarex/plantdisease) de Kaggle
2. Descomprimir y renombrar la carpeta a `plant_village` dentro de `ai-model/`
3. Ejecutar: `python train.py`

### 5. Configurar el Frontend

Editar `frontend/index.html` y reemplazar las variables de configuración:

```javascript
window.SUPABASE_URL      = "https://tu-proyecto.supabase.co";
window.SUPABASE_ANON_KEY = "tu-anon-key";
window.BACKEND_URL       = "http://localhost:3000";
```

### 6. Configurar el ESP32

1. Abrir `hardware/base-station/main.ino` en Arduino IDE
2. Instalar las librerías requeridas:
   - `DHT sensor library` (Adafruit)
   - `ArduinoJson`
3. Editar las credenciales WiFi y la URL del backend
4. Cargar al ESP32

---

## ▶️ Levantar el sistema

Abrir **3 terminales** simultáneamente:

```bash
# Terminal 1 — Modelo de IA
cd ai-model
python app.py

# Terminal 2 — Backend
cd backend
npm run dev

# Terminal 3 — Frontend
# Abrir frontend/index.html en el navegador
# O usar Live Server de VS Code (recomendado)
```

Verificar que todo está corriendo:
- IA: [http://localhost:5000/health](http://localhost:5000/health)
- Backend: [http://localhost:3000/api/health](http://localhost:3000/api/health)
- Frontend: abrir `index.html` en el navegador

---

## 🔌 API REST

| Método | Endpoint | Descripción | Auth |
|     ---|       ---|          ---|   ---|
| GET | `/api/health` | Estado del servidor | No |
| POST | `/api/vuelos` | Iniciar vuelo | Sí |
| GET | `/api/vuelos` | Listar vuelos | Sí |
| PATCH | `/api/vuelos/:id/finalizar` | Finalizar vuelo | Sí |
| PATCH | `/api/vuelos/:id/abortar` | Abortar vuelo | Sí |
| GET | `/api/vuelos/:id/detecciones` | Detecciones de un vuelo | Sí |
| POST | `/api/sensores` | Enviar lectura (ESP32) | API Key |
| GET | `/api/sensores/ultima/:id` | Última lectura | Sí |
| GET | `/api/reportes` | Listar reportes | Sí |
| GET | `/api/reportes/:id` | Detalle de reporte | Sí |
| PATCH | `/api/reportes/:id/revisar` | Marcar revisado | Admin |
| GET | `/api/zonas` | Listar zonas | Sí |
| POST | `/api/zonas` | Crear zona | Admin |
| GET | `/api/zonas/:id/historial` | Historial de zona | Sí |

---

## 🦠 Enfermedades detectadas

| Cultivo | Enfermedad | Condición favorable |
|---|---|---|
| Fresa | Botrytis (moho gris) | Humedad > 80%, temp 15-25°C |
| Fresa | Oidio (cenicilla) | Temp > 25°C, humedad baja |
| Fresa | Antracnosis | Lluvia + temperatura alta |
| Fresa | Mancha angular | Humedad excesiva |
| Tomate | Tizón tardío | Humedad alta + temp fresca |
| Tomate | Fusarium | Suelo húmedo, mal drenaje |
| Tomate | Mosca blanca | Temperatura alta |
| Tomate | Mancha bacteriana | Lluvia + viento |

---

## 🗂️ Roles de usuario

| Rol | Permisos |
|---|---|
| **Admin** | Acceso total — crear zonas, ver todos los vuelos, marcar reportes como revisados |
| **Agrónomo** | Ver vuelos y reportes de su zona asignada, iniciar/finalizar vuelos |

---

## 🔮 Roadmap — Fase 2

- [ ] Vuelo autónomo por waypoints (requiere dron compatible con MAVLink)
- [ ] Módulo de recomendación de fertilizante basado en datos de suelo
- [ ] Integración con nanosensores de nutrientes
- [ ] App móvil para alertas en campo
- [ ] Mapa de calor georreferenciado por vuelo

---

## 📚 Tecnologías utilizadas

**Backend:** Node.js, Express, WebSocket (ws), Supabase JS

**Frontend:** HTML5, CSS3, JavaScript (Vanilla), Supabase CDN

**IA:** Python 3, Flask, YOLOv8 (Ultralytics), OpenCV, NumPy

**Hardware:** ESP32, Arduino IDE, DHT22, FC-28, YL-83

**Base de datos:** Supabase (PostgreSQL) con Row Level Security

**Control de versiones:** Git + GitHub

---

## 📄 Licencia

Proyecto académico desarrollado para UTMa — Aguascalientes, México.

---

*Agro Hawk — Tecnología al servicio del campo mexicano* 🌱

