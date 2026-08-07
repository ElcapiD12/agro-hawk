# Decisiones de diseño — Agro Hawk

> Este documento explica el **por qué** detrás de cada decisión técnica importante.
> Es útil para el equipo, para los jueces del concurso, y para ti mismo
> cuando en 6 meses no recuerdes por qué elegiste algo.

---

## Índice

1. [Arquitectura general](#arquitectura-general)
2. [Backend](#backend)
3. [Frontend](#frontend)
4. [Base de datos](#base-de-datos)
5. [Modelo de IA](#modelo-de-ia)
6. [Hardware](#hardware)
7. [Motor agronómico y reportes](#motor-agronómico-y-reportes)
8. [Despliegue y red](#despliegue-y-red)
9. [Decisiones pendientes](#decisiones-pendientes)
---

## Arquitectura general

---

### ¿Por qué 3 procesos separados (Node.js + Python + Frontend)?

**Decisión:** Separar el backend en Node.js, el modelo de IA en Python, y el frontend como archivos estáticos.

**Alternativa descartada:** Un solo servidor Python (FastAPI) que manejara todo.

**Razón:**
- El ecosistema de Machine Learning vive en Python — PyTorch, OpenCV, Ultralytics son las herramientas estándar y no tienen equivalentes igual de maduros en Node.js
- Node.js maneja WebSockets y concurrencia de forma más natural que Python para comunicación en tiempo real
- Si el modelo de IA falla o necesita reiniciarse, el backend sigue funcionando — el video sigue transmitiéndose aunque no haya detecciones
- Diego ya tenía experiencia con Node.js de proyectos anteriores (paylol, RegistroPJK) — reducir la curva de aprendizaje era prioritario dado el tiempo limitado del concurso

---

### ¿Por qué no usar un framework como React o Vue para el frontend?

**Decisión:** Frontend en HTML + CSS + JavaScript vanilla con módulos IIFE.

**Alternativa descartada:** React con Vite (como en paylol).

**Razón:**
- El dashboard no requiere estado complejo ni renderizado condicional masivo — vanilla JS es suficiente y más simple de depurar
- Sin proceso de build — abrir `index.html` y funciona, sin `npm run dev` adicional
- Más fácil de explicar en una presentación a un jurado mixto (no todos son desarrolladores)
- El equipo de mecatrónica y otras carreras pueden leer y entender el código sin conocer React

---

## Backend

---

### ¿Por qué Express y no Fastify o Hono?

**Decisión:** Express.js como framework del backend.

**Alternativa descartada:** Fastify (más rápido), Hono (más moderno).

**Razón:**
- Express es el estándar de la industria con la mayor cantidad de documentación disponible
- Si alguien del equipo busca un error en Google, encontrará soluciones para Express
- Para el volumen de requests de este proyecto (un dron, pocos sensores) la diferencia de performance es irrelevante

---

### ¿Por qué WebSocket nativo (ws) y no Socket.IO?

**Decisión:** Librería `ws` pura para WebSockets.

**Alternativa descartada:** Socket.IO.

**Razón:**
- Socket.IO agrega una capa de abstracción que no necesitamos — el protocolo WebSocket nativo es suficiente
- Menor peso en el bundle del frontend
- Socket.IO requiere que el cliente también use Socket.IO — con `ws` nativo cualquier cliente WebSocket estándar puede conectarse, incluyendo herramientas de prueba

---

### ¿Por qué un solo archivo de constantes (`constants.js`)?

**Decisión:** Todas las constantes del sistema en `config/constants.js`.

**Razón:**
- Principio de "un solo lugar para cambiar cada cosa" — si necesitas ajustar el umbral de confianza del modelo, sabes exactamente dónde ir
- Evita números y strings mágicos dispersos en el código
- Facilita la configuración para diferentes entornos (desarrollo vs producción)

---

## Frontend

---

### ¿Por qué el patrón IIFE para los módulos JS?

**Decisión:** Cada módulo JS usa el patrón `(() => { ... })()`.

**Alternativa descartada:** ES Modules con `import/export`.

**Razón:**
- ES Modules requieren servidor HTTP para funcionar (no puedes abrir el HTML directamente con `file://`)
- IIFE permite abrir `index.html` directamente en el navegador durante desarrollo
- Encapsula variables privadas sin necesitar bundlers como Webpack o Vite
- El patrón es explícito — es fácil ver qué funciones son públicas (están en el `return`) y cuáles son privadas (empiezan con `_`)

---

### ¿Por qué `requestAnimationFrame` para el overlay de detecciones?

**Decisión:** Usar `requestAnimationFrame` en `detectionOverlay.js` en lugar de `setInterval`.

**Razón:**
- `requestAnimationFrame` se pausa automáticamente cuando la pestaña no está visible — ahorra CPU
- Está sincronizado con el ciclo de refresco del monitor (60fps) — animaciones más suaves
- El navegador puede optimizarlo internamente de formas que `setInterval` no puede

---

### ¿Por qué guardar referencias del DOM al inicio en `videoFeed.js`?

**Decisión:** Guardar `document.getElementById(...)` en variables al iniciar el módulo.

**Razón:**
- `document.getElementById` recorre el árbol DOM completo cada vez que se llama
- A 30 frames por segundo, llamarlo en cada frame son 30 búsquedas por segundo innecesarias
- Guardar la referencia una vez y reutilizarla es más eficiente

---

## Base de datos

---

### ¿Por qué Supabase y no Firebase?

**Decisión:** Supabase como base de datos y autenticación.

**Alternativa descartada:** Firebase (Firestore).

**Razón:**
- Supabase usa PostgreSQL — una base de datos relacional real con joins, foreign keys y constraints. Firebase es NoSQL y no tiene relaciones nativas
- Row Level Security (RLS) de PostgreSQL permite definir permisos a nivel de fila directamente en la base de datos — no en el código de la aplicación
- Diego ya tenía experiencia con Supabase de RegistroPJK y Sistema Ejercicios Pastorales
- El plan gratuito de Supabase incluye 500MB de base de datos y autenticación completa

---

### ¿Por qué coordenadas normalizadas (0.0 a 1.0) en la tabla `detecciones`?

**Decisión:** Guardar `coord_x` y `coord_y` como valores entre 0.0 y 1.0.

**Alternativa descartada:** Guardar píxeles absolutos.

**Razón:**
- Las coordenadas normalizadas son independientes de la resolución del video
- Si mañana cambias la cámara de 480p a 1080p, las coordenadas guardadas siguen siendo válidas
- Es el formato estándar que devuelve YOLOv8 — no hay conversión necesaria al guardar
- El frontend convierte a píxeles multiplicando por el ancho/alto del canvas

---

### ¿Por qué incluir la tabla `waypoints` si es Fase 2?

**Decisión:** Crear la tabla `waypoints` desde el inicio aunque no se use en Fase 1.

**Razón:**
- Agregar una tabla en el futuro es trivial, pero migrar datos existentes para añadir relaciones es costoso
- Los jueces del concurso pueden ver el esquema completo y entender que el sistema está diseñado para escalar
- La tabla existe pero está vacía — no afecta el rendimiento ni la complejidad actual

---

## Modelo de IA

---

### ¿Por qué YOLOv8 y no un clasificador CNN simple?

**Decisión:** YOLOv8 (detector de objetos) en lugar de un clasificador de imágenes.

**Alternativa descartada:** ResNet o MobileNet como clasificador puro.

**Razón:**
- YOLOv8 devuelve la ubicación del objeto detectado (bounding box) — podemos dibujar el rectángulo exactamente sobre la zona enferma en el video
- Un clasificador solo dice "hay botrytis en esta imagen" pero no dónde — menos útil para el agricultor
- YOLOv8 puede detectar múltiples enfermedades en el mismo frame simultáneamente

---

### ¿Por qué YOLOv8 nano y no small o medium?

**Decisión:** `yolov8n.pt` (nano) como modelo base.

**Alternativa descartada:** `yolov8s.pt` o `yolov8m.pt`.

**Razón:**
- El sistema debe correr en una laptop sin GPU dedicada durante el demo del concurso
- YOLOv8 nano corre en CPU a ~20-30 FPS en hardware moderno — suficiente para el análisis cada 10 frames
- La precisión de nano es suficiente para manchas visibles en hojas — no necesitamos detectar objetos microscópicos
- Si en el futuro tienen acceso a hardware con GPU, cambiar a `yolov8s.pt` es una sola línea de código

---

### ¿Por qué modo demo automático en el detector?

**Decisión:** Si no existe el modelo entrenado, el sistema genera detecciones simuladas.

**Razón:**
- Entrenar el modelo tarda horas — el desarrollo del dashboard no puede bloquearse esperando el modelo
- Permite que todo el equipo pruebe el sistema completo desde el primer día
- En el concurso, si el modelo falla por cualquier razón, el demo puede continuar en modo simulado
- Es una decisión de resiliencia — el sistema siempre tiene algo que mostrar

---

### ¿Por qué Plant Village y no un dataset propio?

**Decisión:** Usar Plant Village como dataset base de entrenamiento.

**Alternativa descartada:** Fotografiar plantas enfermas en campo de Aguascalientes.

**Razón:**
- Plant Village tiene 50,000+ imágenes anotadas por expertos — crear ese dataset propio tomaría meses
- Transfer learning permite que el modelo entrene con pocas imágenes propias después de usar Plant Village como base
- En el futuro se puede hacer fine-tuning con imágenes de cultivos de Aguascalientes específicamente para mejorar la precisión local

---

## Hardware

---

### ¿Por qué no modificar el dron Ourlife M10?

**Decisión:** Usar el dron sin modificaciones, agregar el sistema de monitoreo como payload externo.

**Alternativa descartada:** Desmontar el dron y reemplazar el flight controller con ESP32.

**Razón:**
- El Ourlife M10 tiene protocolo propietario cerrado — reprogramar el flight controller requeriría ingeniería inversa
- El riesgo de dañar el dron es alto y el presupuesto no permite reemplazarlo
- Un dron modificado que no vuela no sirve para el concurso — un dron intacto con payload siempre vuela
- El software es la parte central del proyecto, no el hardware del dron

---

### ¿Por qué ESP32-CAM como plan B y no Raspberry Pi?

**Decisión:** ESP32-CAM como fuente de video alternativa al dron.

**Alternativa descartada:** Raspberry Pi Zero 2W con Pi Camera.

**Razón:**
- El ESP32-CAM incluye ESP32 + cámara + WiFi en un solo módulo de ~$120 MXN
- La Raspberry Pi Zero 2W cuesta ~$15 USD + cámara ~$25 USD + más tiempo de configuración
- El ESP32-CAM expone un stream MJPEG HTTP estándar que `streamService.js` ya sabe manejar
- Pesa menos — el dron tiene límite de payload

---

### ¿Por qué una base de control fija en lugar de sensores en el dron?

**Decisión:** Los sensores ambientales están en una estación base fija en campo, no en el dron.

**Razón:**
- Los sensores en el dron añadirían peso y complejidad de cableado
- Las lecturas de un sensor en movimiento (el dron) tienen más ruido que en posición fija
- La estación base puede medir continuamente — antes, durante y después del vuelo
- Permite que el equipo de mecatrónica y nanotecnología trabajen en el hardware de forma independiente al dron


## Motor agronómico y reportes

---

### ¿Por qué priorizar la acción sobre el diagnóstico en la interfaz de Reportes?

**Decisión:** La prescripción ("Qué hacer ahora") es lo primero y siempre visible en cada tarjeta de reporte; el diagnóstico de causa raíz y la confianza del modelo quedan colapsados detrás de un "¿Por qué?".

**Alternativa descartada:** Mostrar primero el diagnóstico técnico (humedad, temperatura, causa raíz) y la recomendación al final, colapsada.

**Razón:**
- Feedback directo del profesor evaluador: el agricultor se comporta como un paciente en el doctor — le importa más la cura rápida que el diagnóstico detallado
- No todos los agrónomos son iguales: unos solo quieren la solución, otros quieren entender el cultivo — la jerarquía de dos niveles (acción visible, razón a un clic) sirve a ambos sin duplicar la interfaz
- Reduce el tiempo de decisión del agricultor en campo, que es justo el objetivo del sistema

---

### ¿Por qué un motor de reglas (`agronomyService.js`) en lugar de texto fijo por enfermedad?

**Decisión:** `evaluarEvolucionYRiesgo()` calcula tendencia (mejorando/empeorando/estabilizado/nuevo) comparando el reporte actual contra el anterior de la misma zona, y cruza esa tendencia con un perfil de tratamiento específico por tipo de patógeno (`PERFIL_ENFERMEDAD`).

**Alternativa descartada:** Diccionario simple de enfermedad → texto de recomendación fijo (`aiService.generarRecomendacion`), sin considerar tendencia ni sensores.

**Razón:**
- Un mismo diagnóstico requiere una respuesta distinta según si la plaga está empeorando (tratamiento de choque) o mejorando (mantenimiento preventivo) — un texto fijo no puede reflejar eso
- Diferenciar por tipo de patógeno (hongo foliar, suelo vascular, insecto) evita errores agronómicos graves — por ejemplo, tratar una plaga de insecto (mosca blanca) con fungicida es incorrecto, y un sistema sin esta distinción lo haría
- Cruzar con lecturas reales de sensores (humedad de suelo, temperatura) durante el vuelo hace que la alerta sea específica a las condiciones de esa zona ese día, no genérica

---

### ¿Por qué mantener `aiService.generarRecomendacion` sin eliminar, aunque ya no se use en el flujo principal?

**Decisión:** El código de `generarRecomendacion` se queda en el repositorio sin borrar, aunque `routes/vuelos.js` ya no lo llama.

**Razón:**
- Sirve como fallback documentado si el motor agronómico nuevo falla en producción y se necesita revertir rápido antes de una demo
- Es más simple de auditar/explicar si un jurado pregunta "¿qué pasa si el modelo de tendencia no tiene datos suficientes?"

---

## Despliegue y red

---

### ¿Por qué IP fija en la laptop del backend en lugar de DHCP?

**Decisión:** Configurar una IP estática en la máquina que corre el backend, usando el hotspot que se usará el día del concurso.

**Alternativa descartada:** Dejar la IP dinámica (DHCP) y actualizar el firmware del ESP32 cada vez que cambie.

**Razón:**
- El firmware del ESP32 tiene la IP del backend hardcodeada (`IP_BACKEND`) — con DHCP, cualquier reconexión de red podría cambiarla y romper la comunicación sin previo aviso, justo el día de la demo
- Configurarla una sola vez antes del concurso elimina una fuente de fallos impredecibles en el momento de mayor presión

---


## Decisiones pendientes

Estas decisiones aún no están tomadas — se documentarán cuando se implementen:

- **¿Qué protocolo usar para vuelo autónomo en Fase 2?** — MAVLink con ArduPilot o DJI SDK
- **¿Cómo almacenar las imágenes de detección?** — Supabase Storage o sistema de archivos local
- **¿Cómo manejar múltiples drones simultáneos?** — arquitectura de múltiples streams
- **¿Cómo hacer el deploy en producción?** — Railway, Render o VPS propio

---

*Última actualización: Agosto 2026*
*Autor: Diego Emanuel Guerrero Ramírez — UTMA Aguascalientes*
