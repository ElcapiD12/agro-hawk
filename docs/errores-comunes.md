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

*Agrega tu error aquí cuando lo encuentres y lo resuelvas.*
*Formato: título claro, cuándo aparece, causa, solución con código.*
