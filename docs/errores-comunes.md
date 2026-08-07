# Errores comunes — Agro Hawk

> Este archivo crece con el proyecto. Cada vez que encuentres un error
> nuevo y lo resuelvas, agrégalo aquí con su solución.
> Formato: describe el error exacto, la causa, y los pasos para resolverlo.

---

## Índice

- [Supabase](#supabase)
- [Backend Node.js](#backend-nodejs)
- [Frontend](#frontend)
- [Modelo de IA Python](#modelo-de-ia-python)
- [Hardware ESP32](#hardware-esp32)

---

## Supabase

---

### `Cannot coerce the result to a single JSON object`

**Cuándo aparece:** Al hacer login, en la consola del navegador.

**Causa:** El usuario existe en Supabase Auth pero no tiene registro en la tabla `usuarios`. Son dos cosas separadas — Auth maneja credenciales, `usuarios` maneja el perfil y rol.

**Solución:**
```sql
-- 1. Verificar si el usuario existe en la tabla
select * from usuarios where id = 'tu-uuid';

-- 2. Si no existe, insertarlo
insert into usuarios (id, nombre, email, rol)
values (
  'uuid-de-supabase-auth',  -- copiar de Authentication → Users
  'Tu nombre',
  'tu@email.com',
  'admin'
);
```

---

### Error 406 al consultar tabla `usuarios`

**Cuándo aparece:** Request a `/rest/v1/usuarios` devuelve status 406.

**Causa:** Row Level Security (RLS) está habilitado en la tabla pero no hay políticas que permitan la lectura.

**Solución rápida (desarrollo):**
```sql
alter table usuarios disable row level security;
```

**Solución correcta (producción):**
```sql
alter table usuarios enable row level security;
create policy "usuario_lee_su_perfil"
on usuarios for select
using (auth.uid() = id);
```

---

### Proyecto de Supabase pausado

**Cuándo aparece:** Al intentar conectarse, mensaje "project is currently paused".

**Causa:** Los proyectos gratuitos de Supabase se pausan automáticamente después de 1 semana sin actividad.

**Solución:**
1. Ir a [supabase.com/dashboard](https://supabase.com/dashboard)
2. Seleccionar el proyecto
3. Hacer clic en **Resume project**
4. Esperar 1-2 minutos

---

## Backend Node.js

---

### `Cannot read properties of undefined (reading 'from')`

**Cuándo aparece:** En alguna ruta del backend, error 500.

**Causa:** El cliente `supabase` no está siendo exportado correctamente desde `supabaseService.js` o no está siendo importado en la ruta.

**Solución:** Verificar que `supabaseService.js` exporte el cliente:
```javascript
module.exports = {
  supabase,  // ← esta línea debe existir
  crearVuelo,
  // ...resto
};
```

Y que la ruta lo importe correctamente:
```javascript
const { supabase } = require('../services/supabaseService');
```

Después de corregir, reiniciar el backend:
```bash
Ctrl + C
npm run dev
```

---

### Puerto 3000 ya está en uso

**Cuándo aparece:** `Error: listen EADDRINUSE: address already in use :::3000`

**Causa:** Hay otro proceso usando el puerto 3000, probablemente una instancia anterior del backend que no se cerró bien.

**Solución en Windows:**
```bash
# Encontrar el proceso
netstat -ano | findstr :3000

# Matar el proceso (reemplazar PID con el número encontrado)
taskkill /PID <PID> /F
```

**Solución en Mac/Linux:**
```bash
lsof -ti:3000 | xargs kill -9
```

---

### `JWT expired` o `invalid JWT`

**Cuándo aparece:** Las rutas protegidas devuelven 401.

**Causa:** El token de Supabase expiró (duran 1 hora por defecto) o el usuario cerró sesión.

**Solución:** Hacer logout y login nuevamente en el dashboard. Supabase renueva el token automáticamente si el usuario está activo — si expira es porque la sesión lleva mucho tiempo inactiva.

---

## Frontend

---

### Las vistas aparecen en blanco al navegar

**Cuándo aparece:** Al hacer clic en Sensores, Reportes o Zonas, la vista aparece completamente vacía.

**Causa:** La función `_cambiarVista` agrega la clase `active` pero no quita la clase `hidden` que tienen las vistas por defecto en el HTML.

**Solución en `app.js`:**
```javascript
function _cambiarVista(nombreVista) {
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => {
    v.classList.remove('active');
    v.classList.add('hidden');    // ocultar todas
  });

  document.querySelector(`[data-view="${nombreVista}"]`).classList.add('active');
  const vista = document.getElementById(`view-${nombreVista}`);
  vista.classList.remove('hidden');  // mostrar la seleccionada
  vista.classList.add('active');

  if (nombreVista === 'reportes') _cargarReportes();
  if (nombreVista === 'zonas')    _cargarZonas();
}
```

---

### `Multiple GoTrueClient instances detected`

**Cuándo aparece:** En la consola del navegador al cargar el dashboard.

**Causa:** Se están creando dos clientes de Supabase — uno en `app.js` y otro dentro de `obtenerPerfilUsuario` en `api.js`.

**No es un error fatal** — el sistema funciona, pero puede causar comportamiento indefinido.

**Solución:** En `app.js` exponer el cliente globalmente:
```javascript
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window._supabaseClient = supabaseClient; // agregar esta línea
```

En `api.js`, `obtenerPerfilUsuario` usar el cliente existente:
```javascript
async function obtenerPerfilUsuario(userId) {
  const { data, error } = await window._supabaseClient
    .from('usuarios')
    .select('nombre, rol, zona_id')
    .eq('id', userId)
    .single();

  if (error) throw new Error('Error al obtener perfil: ' + error.message);
  return data;
}
```

---

### `favicon.ico 404`

**Cuándo aparece:** En la consola del navegador, error 404 para favicon.

**Causa:** El proyecto no tiene ícono de pestaña definido.

**No es un error real** — no afecta el funcionamiento.

**Solución (opcional):** Agregar en el `<head>` del `index.html`:
```html
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>⬡</text></svg>">
```

---

### El WebSocket no conecta

**Cuándo aparece:** El indicador de estado muestra "Desconectado" aunque el backend está corriendo.

**Causa posible 1:** El backend no está corriendo. Verificar la Terminal 2.

**Causa posible 2:** El puerto del WebSocket es diferente. Verificar que `websocket.js` use `ws://localhost:3000` y que el backend corra en ese puerto.

**Causa posible 3:** CORS bloqueando la conexión WebSocket. Verificar que `server.js` tenga CORS habilitado.

---

## Modelo de IA Python

---

### `ModuleNotFoundError: No module named 'flask'`

**Cuándo aparece:** Al ejecutar `python app.py`.

**Causa:** Las dependencias no están instaladas.

**Solución:**
```bash
pip install flask flask-cors opencv-python numpy
```

Si tienes múltiples versiones de Python:
```bash
pip3 install flask flask-cors opencv-python numpy
# o
python -m pip install flask flask-cors opencv-python numpy
```

---

### `ModuleNotFoundError: No module named 'cv2'`

**Cuándo aparece:** Al ejecutar `python app.py` después de instalar flask.

**Causa:** OpenCV no está instalado o se instaló la versión incorrecta.

**Solución:**
```bash
pip install opencv-python
```

> Nota: el paquete se llama `opencv-python` pero se importa como `cv2`.

---

### El modelo corre en modo DEMO aunque instalé ultralytics

**Cuándo aparece:** El log dice "Modo DEMO activado" aunque `ultralytics` está instalado.

**Causa:** El archivo del modelo entrenado no existe en `ai-model/modelo/agro_hawk.pt`.

**Solución:** Entrenar el modelo primero:
```bash
cd ai-model
python train.py
```

O si ya lo entrenaste, verificar que el archivo existe:
```bash
ls ai-model/modelo/
# Debe mostrar: agro_hawk.pt
```

---

### `train.py` no encuentra las imágenes de Plant Village

**Cuándo aparece:** Al ejecutar `python train.py`, error de carpeta no encontrada.

**Causa:** El dataset no está en la ubicación correcta.

**Solución:** La estructura debe ser exactamente:
```
ai-model/
└── plant_village/
    ├── Strawberry___Botrytis_Leaf_Blight/
    │   ├── imagen1.jpg
    │   └── ...
    ├── Strawberry___healthy/
    └── Tomato___Late_blight/
```

Descargar de: https://www.kaggle.com/datasets/emmarex/plantdisease

---

## Hardware ESP32

---

### El ESP32 no se conecta al WiFi

**Cuándo aparece:** El Serial Monitor muestra puntos continuos sin conectar.

**Causa posible 1:** Credenciales WiFi incorrectas en `main.ino`.

**Causa posible 2:** La red es 5GHz — el ESP32 solo soporta 2.4GHz.

**Solución:** Verificar que SSID y password sean correctos y que la red sea 2.4GHz.

---

### El ESP32 conecta al WiFi pero no envía datos al backend

**Cuándo aparece:** WiFi conectado pero no llegan lecturas al backend.

**Causa posible 1:** La IP del backend en `main.ino` es incorrecta. Usar la IP local de la computadora, no `localhost`.

**Causa posible 2:** No hay un vuelo activo. El ESP32 solo envía datos si `vueloId` está configurado.

**Solución:**
1. Verificar la IP de tu computadora: `ipconfig` (Windows) o `ifconfig` (Mac/Linux)
2. Actualizar `BACKEND_URL` en `main.ino` con esa IP
3. Enviar el vuelo_id por Serial: `VUELO:uuid-del-vuelo`

---

---

## Sesión — Roles, RLS y autenticación

---

### Las políticas RLS no funcionan con la service_role key del backend

**Cuándo aparece:** El agrónomo ve zonas/reportes de otros usuarios aunque las políticas RLS estén configuradas.

**Causa:** El backend usa `SUPABASE_SERVICE_KEY` (service_role) que ignora completamente el RLS — es una key de superadmin. Las políticas RLS solo aplican cuando se usa la `anon key`.

**Solución:** Filtrar por usuario directamente en el backend con `req.usuario.id` y `req.usuario.rol`:

```javascript
// En lugar de depender de RLS, filtrar en el query
if (req.usuario.rol !== 'admin') {
  query = query.eq('created_by', req.usuario.id);
}
```

---

### `_mostrarCambiarPass is not defined`

**Cuándo aparece:** Al cargar el dashboard, error en consola al detectar sesión activa.

**Causa:** La función `_mostrarCambiarPass` está declarada después del `DOMContentLoaded` que la llama.

**Solución:** Mover la función **antes** del `DOMContentLoaded` en `app.js`.

---

### `_validarRequisitos is not defined`

**Cuándo aparece:** Al escribir en el campo de nueva contraseña.

**Causa:** La función está declarada después del `_registrarEventos` que registra el listener.

**Solución:** Mover `_validarRequisitos` antes de `_registrarEventos` en `app.js`.

---

### El dashboard muestra datos del usuario anterior al cambiar de sesión

**Cuándo aparece:** Admin cierra sesión, agrónomo inicia sesión — sigue viendo datos del admin hasta recargar.

**Causa:** El STATE global no se limpia completamente al hacer logout.

**Solución:** En el evento de logout limpiar todo el STATE:

```javascript
STATE.usuario     = null;
STATE.vueloActivo = null;
STATE.vueloId     = null;
STATE.detecciones = [];
STATE.wsConectado = false;
document.querySelectorAll('.admin-only').forEach(el => el.classList.add('hidden'));
```

---

### La pantalla de cambio de contraseña aparece antes del login

**Cuándo aparece:** Al recargar la página, aparece la pantalla de cambio de contraseña en lugar del login.

**Causa:** Hay una sesión guardada en el navegador del usuario con contraseña temporal.

**Solución:** Agregar al inicio del `DOMContentLoaded`:

```javascript
document.getElementById('screen-cambiar-pass').classList.add('hidden');
document.getElementById('screen-dashboard').classList.add('hidden');
```

O cerrar sesión forzadamente desde consola y usar ventana de incógnito para pruebas.

---

### CORS bloqueando peticiones al backend

**Cuándo aparece:** `Access to fetch blocked by CORS policy` en consola del navegador.

**Causa:** El middleware de CORS se registra después de las rutas en `server.js`. En Express el orden importa.

**Solución:** Asegurarse que `app.use(cors(...))` va **antes** de todas las rutas:

```javascript
// ✅ Correcto — middlewares primero
app.use(cors({ origin: ['http://127.0.0.1:5500', 'http://localhost:5500'] }));
app.use(express.json());

// Rutas después
app.use('/api/vuelos', rutasVuelos);
app.use('/api/usuarios', rutasUsuarios);
```

---

### Error 406 al consultar tabla usuarios

**Cuándo aparece:** Login falla con `Cannot coerce the result to a single JSON object`.

**Causa 1:** El usuario existe en Supabase Auth pero no tiene registro en la tabla `usuarios`.
**Causa 2:** RLS habilitado sin política que permita al usuario leer su propio perfil.

**Solución:**
```sql
-- Verificar que existe el registro
select * from usuarios where id = 'uuid-del-usuario';

-- Si no existe, insertarlo
insert into usuarios (id, nombre, email, rol)
values ('uuid', 'Nombre', 'email@ejemplo.com', 'admin');

-- Política para que cada usuario lea su perfil
create policy "usuario_lee_su_propio_perfil"
on usuarios for select
using (auth.uid() = id);
```

---

## Sesión — Hardware ESP32

---

### ESP32 conecta al WiFi pero no alcanza el backend

**Cuándo aparece:** `[HTTP] ✗ Sin respuesta del servidor` en Serial Monitor aunque el backend corra.

**Causa:** El ESP32 usa la IP `localhost` o una IP incorrecta. `localhost` solo funciona en la misma máquina — el ESP32 necesita la IP real de la computadora.

**Solución:**
1. Encontrar la IP de la laptop: `ipconfig` (Windows) o `ifconfig` (Mac/Linux)
2. Actualizar en `main.ino`:
```cpp
const char* BACKEND_URL = "http://192.168.1.X:3000/api/sensores";
```
3. Verificar que ESP32 y laptop estén en la misma red WiFi.

---

### Sensor de suelo siempre devuelve 0%

**Cuándo aparece:** `Suelo: 0.0%` aunque el sensor esté en tierra húmeda.

**Causa:** Los valores `SUELO_SECO` y `SUELO_HUMEDO` no están calibrados para ese sensor específico.

**Solución:** Ejecutar comando `TEST` en Serial Monitor con el sensor en aire y en agua para obtener los valores reales, luego actualizar:

```cpp
#define SUELO_SECO   3500  // Valor en aire — calibrar con TEST
#define SUELO_HUMEDO  500  // Valor en agua — calibrar con TEST
```

---

## Sesión — Reportes y motor agronómico

---

### `ReferenceError: Cannot access 'alertasGeneradas' before initialization`

**Cuándo aparece:** Al recibir `POST /sensores` con un `vuelo_id` activo (no aparece durante el precheck, porque ahí `vuelo_id` llega vacío).

**Causa:** La variable se usaba dentro de un bloque `if (vuelo_id) { ... }` **antes** de su declaración con `let` más abajo en la misma función. JavaScript tiene "temporal dead zone" — aunque el código esté en el mismo scope, acceder a una variable `let`/`const` antes de la línea donde se declara lanza error, sin importar que esté dentro de un `if` anterior.

**Solución:** Declarar `let alertasGeneradas = []` una sola vez, al inicio del bloque `try`, antes de cualquier uso — y consolidar la lógica de generación de alertas + aborto por lluvia en un solo bloque `if (vuelo_id) { ... }`, sin repetirlo dos veces en la función.

---

### El `<details>` de "¿Por qué?" aparece duplicado con el mismo texto dos veces

**Cuándo aparece:** En la tarjeta de reporte, después de agregar el bloque de confianza del modelo.

**Causa:** Al insertar el nuevo contenido, quedaron dos etiquetas `<details>` anidadas una dentro de otra por un cierre de `<div>` mal colocado — el navegador "corrige" el HTML mal formado de forma impredecible, generando el bloque visualmente duplicado.

**Solución:** Revisar que cada `<div>` de apertura tenga su cierre en el lugar correcto antes de anidar nuevos elementos — especialmente al copiar/pegar bloques de template literals grandes. Un solo `<details>` debe envolver tanto la razón (`diagnosticoDetallado.razon`) como la confianza del modelo, no uno dentro del otro.

---

### Una función definida en `app.js` funciona dentro de `reportModule.js` sin importarla

**Cuándo aparece:** No genera error — funciona "por accidente".

**Causa:** Como ambos archivos se cargan como `<script>` clásicos (no `type="module"`), cualquier `function` declarada en el nivel superior de un archivo se vuelve global (`window.nombreFuncion`). Una función escrita por error en `app.js` en lugar de dentro del IIFE de `reportModule.js` sigue siendo alcanzable desde ahí por la cadena de scopes hasta `window`.

**Riesgo:** Si se reordenan los `<script>` en `index.html`, o se elimina `app.js`, la función deja de existir y el error aparece sin ninguna pista obvia de que la causa es la ubicación del archivo, no la lógica.

**Solución:** Mantener cada función dentro del módulo (IIFE) al que pertenece lógicamente, aunque JS lo permita de otra forma. Revisar con `grep -n "function _nombreFuncion"` en qué archivo quedó declarada si algo "funciona pero no debería".

---

### `TypeError: ReportModule.mostrarReporteRapido is not a function`

**Cuándo aparece:** Al finalizar un vuelo desde el dashboard.

**Causa:** `app.js` llama a `ReportModule.mostrarReporteRapido(...)`, pero `reportModule.js` solo exporta `{ renderizarVista }` en su `return` — la función nunca se implementó.

**Solución (rápida, usada en demo):** Quitar la llamada y redirigir directo a la vista de Reportes tras finalizar:
```javascript
async function _finalizarVuelo() {
  ...
  const resultado = await API.finalizarVuelo(STATE.vueloId);
  _resetearEstadoVuelo();
  _cambiarVista('reportes');
  ...
}
```
**Nota:** el `PATCH /vuelos/:id/finalizar` sí se ejecuta completo antes de esta línea — si aparece este error, el reporte probablemente ya se generó correctamente; solo falló el resumen visual.

---

### La recomendación no cambia según el tipo de enfermedad detectada

**Cuándo aparece:** Todos los reportes muestran el mismo tratamiento (ej. fungicida) sin importar si la detección real fue un hongo o un insecto.

**Causa:** `enfermedad_principal` se leía como `detecciones?.[0]?.clase`, pero la columna real en la tabla `detecciones` se llama `enfermedad`. El valor siempre llegaba `undefined`, y el sistema caía a un fallback fijo.

**Solución:** Usar el nombre de columna correcto:
```javascript
enfermedad_principal: detecciones?.[0]?.enfermedad || null
```
**Lección:** verificar nombres de columna contra el schema real (`\d detecciones` en SQL, o el CREATE TABLE del README) en vez de asumir por el nombre que "suena lógico".

---

### Un `<select>` no dispara su función al cambiar de valor

**Cuándo aparece:** El evento `change` sí se dispara (confirmado en consola), pero la función esperada nunca actualiza la vista.

**Causa:** El `addEventListener` correspondiente estaba registrado en el bloque equivocado dentro de `_registrarEventos()` (pegado junto a un listener de otro botón sin relación), por lo que nunca se enganchó al elemento correcto.

**Solución:** Agrupar los listeners de un mismo módulo juntos en `_registrarEventos()`, con su comentario de sección (`// ── Zonas ──`), y verificar con:
```javascript
document.getElementById('mi-select').addEventListener('change', () => console.log('disparó'));
```
en consola para confirmar si el evento llega antes de revisar la lógica interna de la función.

---

### La gráfica de tendencia (Canvas) se ve borrosa y/o estirada

**Cuándo aparece:** En pantallas de alta densidad de píxeles (la mayoría de laptops modernas), con pocos puntos de datos (2-3 vuelos).

**Causa doble:**
1. El canvas no compensa `devicePixelRatio` — en pantallas HiDPI, un canvas de resolución 1:1 se ve difuminado.
2. La línea del gráfico toca los bordes exactos del canvas (x=0 a x=ancho), exagerando la pendiente visual con pocos puntos.

**Solución:** Escalar el canvas por `devicePixelRatio` con `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`, y agregar padding interno (`padX`, `padTop`, `padBottom`) para que la línea no toque los bordes del lienzo.