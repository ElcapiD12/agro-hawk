# ⬡ AGRO HAWK
### Sistema Inteligente de Monitoreo Agrícola con Dron

> Proyecto integrador desarrollado por estudiantes de la **Universidad Tecnológica Metropolitana de Aguascalientes (UTMa)** para el concurso nacional universitario.

---

## 🌿 ¿Qué es Agro Hawk?

Agro Hawk es un sistema de monitoreo agrícola que combina un dron con visión artificial e inteligencia artificial para detectar enfermedades en cultivos de **fresa y tomate** en tiempo real.

El sistema captura video aéreo del cultivo, analiza cada frame con un modelo YOLOv8 entrenado específicamente para detectar enfermedades, y muestra los resultados en un dashboard web interactivo en tiempo real — integrando análisis de causa raíz agronómica, gráficas de tendencia ambiental/afectación y lecturas de una estación base en campo.

---

## 👥 Equipo

| Integrante                           | Carrera                  | Rol |

| **Diego Emanuel Guerrero Ramírez**   | Desarrollo de Software   | Arquitectura, Backend, Frontend, IA |
| **Eric Giobanni Lara Aguirre**       | Mecatrónica              | Hardware, base de control, integración física |
| **Brandon de Jesús Regalado Piña**   | Electromovilidad         | Sistema eléctrico, gestión de energía |
| **Alissandra Gutiérrez Ávila**       | Nanotecnología           | Sensores, marco teórico nanotecnología |
| **Jazmín Esmeralda Jara de la Cruz** | Negocios Internacionales | Análisis de mercado, sustentabilidad |
| **Cristian Daniel Dimas**            | Negocios Internacionales | Viabilidad económica, modelo de negocio |

---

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

| Capa              | Tecnología                           | Descripción |

| **Hardware**      | ESP32, Arduino                       | Base de control con sensores ambientales (humedad, temperatura, lluvia, viento) |
| **Stream**        | Ourlife M10 / ESP32-CAM              | Captura y transmisión de video aéreo |
| **Backend**       | Node.js + Express + WebSocket        | API REST, orquestación y comunicación bidireccional en tiempo real |
| **IA**            | Python + Flask + YOLOv8              | Detección de patologías e interferencias fitosanitarias |
| **Base de datos** | Supabase (PostgreSQL)                | Almacenamiento, relaciones RLS y autenticación JWT |
| **Frontend**      | HTML5 + CSS3 + JS (Vanilla) + Canvas | Dashboard modular compacto, monitoreo continuo y reporte agronómico |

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
│   │   ├── reportes.js           # Gestión de reportes y diagnóstico
│   │   └── zonas.js              # Gestión de zonas de cultivo y ranchos
│   ├── services/
│   │   ├── supabaseService.js    # Capa de acceso a datos
│   │   ├── streamService.js      # Captura del stream del dron
│   │   └── aiService.js          # Comunicación con el modelo YOLOv8
│   ├── server.js                 # Servidor principal Express + WebSocket
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── css/
│   │   └── styles.css            # Tema industrial cibernético/oscuro
│   ├── js/
│   │   ├── app.js                # Coordinador principal del dashboard
│   │   ├── api.js                # Client HTTP para consumo de backend
│   │   ├── websocket.js          # Conexión y subscripción en tiempo real
│   │   ├── videoFeed.js          # Renderizado del stream de video
│   │   ├── sensorPanel.js        # Panel de datos ambientales en vivo
│   │   ├── detectionOverlay.js   # Bounding boxes de IA sobre el canvas
│   │   └── reportModule.js       # Diagnóstico de Causa Raíz, Sparklines & Historial Desplegable
│   └── index.html
├── ai-model/
│   ├── detector.py               # Lógica de inferencia del modelo YOLOv8
│   ├── app.py                    # Servidor Flask (API REST de inferencia)
│   ├── train.py                  # Entrenamiento con Plant Village
│   └── requirements.txt
```

---

## ⚡ Novedades y Mejoras Recientes en la Interfaz (UI/UX)

* **Dashboard Agronómico Compacto (Layout a 2 Columnas):** Rediseño optimizado para pantallas de monitoreo que aprovecha el espacio horizontal, evitando tarjetas gigantes y mejorando la densidad de información.
* **Diagnóstico de Causa Raíz Fitosanitaria:** Evaluación cualitativa automática que explica la razón ambiental/microclimática (humedad foliar, microclimas, cambios térmicos) detrás del nivel de afectación detectado.
* **Gráfica de Tendencia Sparkline en Canvas:** Renderizado dinámico ultra ligero sin librerías externas para visualizar la evolución del porcentaje de afectación a lo largo de los vuelos registrados.
* **Historial y Prescripción Desplegables (`<details>`):** Muestra por defecto solo el último escaneo y el análisis más reciente, manteniendo accesible el historial de vuelos anteriores mediante un acordeón interactivo que optimiza el espacio en pantalla.

---

## 🚀 Instalación y configuración

### Requisitos previos

- Node.js 18+
- Python 3.10+
- Cuenta en [Supabase](https://supabase.com)
- Arduino IDE (para el ESP32)

### 1. Clonar el repositorio

bash
git clone [https://github.com/ElcapiD12/agro-hawk.git](https://github.com/ElcapiD12/agro-hawk.git)
cd agro-hawk


### 2. Configurar Supabase
Crear un proyecto en supabase.com

Ir a SQL Editor y ejecutar el script para crear la base de datos:

SQL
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

-- Habilitar RLS
alter table vuelos enable row level security;
create policy "agronomo_sus_vuelos" on vuelos
  for select using (
    auth.uid() in (select id from usuarios where rol = 'admin')
    or zona_id in (select zona_id from usuarios where id = auth.uid())
  );

  Obtener las llaves de API en Settings → API (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY).

3. Ir a **Settings → API** y copiar:
   - `Project URL` → `SUPABASE_URL`
   - `anon public` → `SUPABASE_ANON_KEY`
   - `service_role` → `SUPABASE_SERVICE_KEY`

### 3. Configurar Backend, IA y Frontend
Backend:

Bash
cd backend
npm install
cp .env.example .env
# Configurar variables de entorno en .env
Modelo IA:

Bash
cd ai-model
pip install -r requirements.txt
Frontend:
Verificar las credenciales en frontend/index.html:

JavaScript
window.SUPABASE_URL     = "[https://tu-proyecto.supabase.co](https://tu-proyecto.supabase.co)";
window.SUPABASE_ANON_KEY = "tu-anon-key";
window.BACKEND_URL      = "http://localhost:3000";
▶️ Ejecución del Sistema
Abre 3 terminales:

Bash
# Terminal 1 — Servicio de IA (Flask + YOLOv8)
cd ai-model
python app.py

# Terminal 2 — Backend API + WebSocket (Node.js)
cd backend
npm run dev

# Terminal 3 — Frontend Dashboard
# Servir con Live Server de VS Code o abrir directamente index.html


## 🔌 API REST

Método  Endpoint                    Descripción                                Auth

GET     |api/health                 Estado del servidor                         No
POST    |api/vuelos                 Iniciar nuevo vuelo de monitoreo            Sí
GET     |api/vuelos                 Obtener listado de vuelos                   Sí
PATCH   |api/vuelos|:id|finalizar   Finalizar v/elo activo                      Sí
POST    |api/sensores               Recibir datos de la estación base (ESP32)   API Key
GET     |api/reportes               Listar reportes y análi/is comparativos     Sí
GET     |api/reportes|:id           Obtener detalle com/leto de un reporte      Sí
GET     |api/zonas                  Listar zonas y ranchos reg/strados          Sí

---

## 🦠 Enfermedades detectadas

Cultivo       Enfermedad/Patología    Condición Ambiental Crítica

Fresa         Botrytis (moho gris)    Humedad foliar > 80%, Temp 15-25°C
Fresa         Oidio (cenicilla)       Temperatura > 25°C, Humedad baja
Fresa         Antracnosis             Lluvia + Temperatura elevada
Tomate        Tizón tardío            Humedad alta + Temperatura fresca
Tomate        Fusarium                Suelo saturado, drenaje deficiente
Tomate        Mosca blanca            Alta temperatura en invernadero

---

## 🗂️ Roles de usuario

| Rol | Permisos |
|---|---|
| **Admin** | Acceso total — crear zonas, ver todos los vuelos, marcar reportes como revisados |
| **Agrónomo** | Ver vuelos y reportes de su zona asignada, iniciar/finalizar vuelos |

---
## 🔧 Estado del Hardware

**Sensores instalados y funcionando:**
- DHT11 — temperatura y humedad del aire
- YL-38 — humedad de suelo (analógico)
- MH Rain — detección de lluvia, con alerta inmediata y aborto automático de vuelo
- GY-68 (BMP085) — presión atmosférica, además como respaldo de temperatura si el DHT11 falla
- GY-273 (HMC5883L) — orientación/brújula, con filtro EMA para suavizar lecturas

**Pendientes de adquisición:**
- Anemómetro — el precheck de condiciones de vuelo y las lecturas de sensores envían `velocidad_viento: 0` de forma fija mientras no se instale; el sistema está preparado para integrarlo sin cambios de arquitectura, solo agregar la lectura del sensor real en el firmware.
- ESP32-CAM — el streaming de video usa el dron Ourlife M10 como fuente primaria; el ESP32-CAM está contemplado como plan B / expansión futura.
- GPS NEO-M8N — para georreferenciación de detecciones y mapa de calor (ver Roadmap Fase 2).

## invernadero🔮 Roadmap — Fase 2

[x] Rediseño de interfaz compacta con análisis de causa raíz.
[x] Integración de gráficos nativos en Canvas para seguimiento histórico.
[ ] Vuelo autónomo por waypoints (soporte MAVLink / ArduPilot).
[ ] Módulo de recomendación de nutrición/fertilización según datos de suelo.
[ ] Mapa de calor (Heatmap) georreferenciado por zona y vuelo.

---

## 📚 Tecnologías utilizadas

Backend: Node.js, Express, WebSocket (ws), Supabase JS.

Frontend: HTML5, CSS3 Custom Properties, JavaScript ES6+, HTML5 Canvas.

IA & Visión: Python 3, Flask, YOLOv8 (Ultralytics), OpenCV, NumPy.

Hardware: ESP32, Arduino IDE, Sensores DHT22, FC-28, Anemómetro.

Base de Datos: Supabase (PostgreSQL) con RLS (Row Level Security).

Control de versiones: Git + GitHub

---

## 📄 Licencia

Proyecto académico e integrador desarrollado para la Universidad Tecnológica Metropolitana de Aguascalientes (UTMA) — Aguascalientes, México.

Agro Hawk — Tecnología al servicio del campo mexicano 🌱