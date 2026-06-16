// ─── Agro Hawk · app.js ───────────────────────────────────────────────────────
//
// Archivo principal del frontend. Se ejecuta cuando el HTML está listo.
// Su trabajo es coordinar todo:
//   1. Autenticación con Supabase
//   2. Navegación entre vistas
//   3. Control de vuelos (iniciar, finalizar, abortar)
//   4. Distribuir mensajes del WebSocket a cada módulo
//
// REGLA: este archivo NO hace fetch al backend directamente.
// Para eso existe api.js. app.js solo coordina.
// ─────────────────────────────────────────────────────────────────────────────

// ── Cliente de Supabase ───────────────────────────────────────────────────────
// createClient viene del CDN de Supabase que cargamos en index.html.
// Necesita tu URL y tu anon key (pública, segura de exponer).
const { createClient } = supabase;

const SUPABASE_URL      = window.SUPABASE_URL;
const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY;

const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window._supabaseClient = supabaseClient; // ── Estado global ─────────────────────────────────────────────────────────────
// Toda la información del momento actual vive aquí en un solo objeto.
// Ningún otro archivo modifica esto directamente.
const STATE = {
  usuario:      null,   // Datos del usuario autenticado
  vueloActivo:  null,   // Datos del vuelo corriendo ahora
  vueloId:      null,   // UUID del vuelo activo
  detecciones:  [],     // Detecciones del vuelo actual
  wsConectado:  false,  // Estado del WebSocket
};

// Exponemos STATE globalmente para que otros módulos lo lean
window.APP_STATE = STATE;

// ── Arranque ──────────────────────────────────────────────────────────────────
// DOMContentLoaded se dispara cuando el HTML está listo.
// Es el punto de entrada de toda la aplicación.
document.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await supabaseClient.auth.getSession();

  if (session) {
    // Ya hay sesión guardada — ir directo al dashboard
    await _cargarUsuario(session.user);
    _mostrarDashboard();
  } else {
    // Sin sesión — mostrar login
    _mostrarLogin();
  }

  _registrarEventos();
});

// ─────────────────────────────────────────────────────────────────────────────
// AUTENTICACIÓN
// ─────────────────────────────────────────────────────────────────────────────

async function _cargarUsuario(authUser) {
  // Obtener perfil extendido del usuario (rol, zona) desde Supabase
  const perfil = await API.obtenerPerfilUsuario(authUser.id);

  STATE.usuario = {
    id:      authUser.id,
    email:   authUser.email,
    nombre:  perfil?.nombre  || authUser.email,
    rol:     perfil?.rol     || 'agronomo',
    zona_id: perfil?.zona_id || null,
    token:   (await supabaseClient.auth.getSession()).data.session.access_token,
  };

  // Pasar el token a api.js para que todas las peticiones lo incluyan
  API.setToken(STATE.usuario.token);
  _actualizarUIUsuario();
}

function _actualizarUIUsuario() {
  const { nombre, rol } = STATE.usuario;

  // Calcular iniciales del nombre para el avatar
  // "Diego García" → "DG"
  const iniciales = nombre
    .split(' ')
    .map(p => p[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  document.getElementById('user-avatar').textContent = iniciales;
  document.getElementById('user-nombre').textContent = nombre;
  document.getElementById('user-rol').textContent    = rol;

  // Mostrar secciones de admin solo si el rol es admin
  if (rol === 'admin') {
    document.querySelectorAll('.admin-only').forEach(el => el.classList.remove('hidden'));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// NAVEGACIÓN ENTRE PANTALLAS Y VISTAS
// ─────────────────────────────────────────────────────────────────────────────

function _mostrarLogin() {
  document.getElementById('screen-login').classList.remove('hidden');
  document.getElementById('screen-dashboard').classList.add('hidden');
}

function _mostrarDashboard() {
  document.getElementById('screen-login').classList.add('hidden');
  document.getElementById('screen-dashboard').classList.remove('hidden');

  // Inicializar WebSocket al entrar al dashboard
  // Le pasamos el token para autenticarlo y la función que maneja mensajes
  WS.conectar(STATE.usuario.token, _manejarMensajeWS);

  // Cargar datos iniciales
  _cargarZonas();
}

// Cambia entre Monitor, Sensores, Reportes y Zonas
function _cambiarVista(nombreVista) {
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => {
    v.classList.remove('active');
    v.classList.add('hidden');    // ← ocultar todas
  });

  document.querySelector(`[data-view="${nombreVista}"]`).classList.add('active');
  const vista = document.getElementById(`view-${nombreVista}`);
  vista.classList.remove('hidden');  // ← mostrar la seleccionada
  vista.classList.add('active');

  if (nombreVista === 'reportes') _cargarReportes();
  if (nombreVista === 'zonas')    _cargarZonas();
}

// ─────────────────────────────────────────────────────────────────────────────
// CONTROL DE VUELOS
// ─────────────────────────────────────────────────────────────────────────────

async function _iniciarVuelo() {
  const zona_id = document.getElementById('select-zona').value;
  if (!zona_id) {
    alert('Selecciona una zona antes de iniciar el vuelo.');
    return;
  }

  // Leer crop_type desde el data attribute de la opción seleccionada
  const opcion    = document.getElementById('select-zona').selectedOptions[0];
  const crop_type = opcion.dataset.crop || 'fresa';

  try {
    const vuelo = await API.iniciarVuelo({ zona_id, crop_type, bateria_inicio: 100 });

    STATE.vueloActivo = vuelo;
    STATE.vueloId     = vuelo.id;
    STATE.detecciones = [];

    // Cambiar botones: ocultar Iniciar, mostrar Finalizar y Abortar
    document.getElementById('btn-iniciar-vuelo').classList.add('hidden');
    document.getElementById('btn-finalizar-vuelo').classList.remove('hidden');
    document.getElementById('btn-abortar-vuelo').classList.remove('hidden');
    document.getElementById('select-zona').disabled = true;

    _actualizarPanelVuelo(vuelo);
    _limpiarDetecciones();

    console.log('[App] Vuelo iniciado:', vuelo.id);
  } catch (err) {
    console.error('[App] Error al iniciar vuelo:', err);
    alert('Error al iniciar el vuelo. Verifica la conexión con el servidor.');
  }
}

async function _finalizarVuelo() {
  if (!STATE.vueloId) return;

  if (!confirm('¿Finalizar el vuelo y generar el reporte automático?')) return;

  try {
    const resultado = await API.finalizarVuelo(STATE.vueloId);

    // Mostrar un resumen rápido del reporte generado
    ReportModule.mostrarReporteRapido(resultado.reporte);
    _resetearEstadoVuelo();

    console.log('[App] Vuelo finalizado. Reporte:', resultado.reporte.id);
  } catch (err) {
    console.error('[App] Error al finalizar vuelo:', err);
    alert('Error al finalizar el vuelo.');
  }
}

async function _abortarVuelo() {
  if (!STATE.vueloId) return;

  if (!confirm('⚠️ ¿Abortar el vuelo? Se perderán las detecciones no guardadas.')) return;

  try {
    await API.abortarVuelo(STATE.vueloId);
    _resetearEstadoVuelo();
    console.log('[App] Vuelo abortado.');
  } catch (err) {
    console.error('[App] Error al abortar vuelo:', err);
  }
}

function _resetearEstadoVuelo() {
  STATE.vueloActivo = null;
  STATE.vueloId     = null;
  STATE.detecciones = [];

  document.getElementById('btn-iniciar-vuelo').classList.remove('hidden');
  document.getElementById('btn-finalizar-vuelo').classList.add('hidden');
  document.getElementById('btn-abortar-vuelo').classList.add('hidden');
  document.getElementById('select-zona').disabled = false;

  document.getElementById('vuelo-info').innerHTML = '<p class="no-data">Sin vuelo activo</p>';

  VideoFeed.detener();
  _limpiarDetecciones();
}

// ─────────────────────────────────────────────────────────────────────────────
// WEBSOCKET — DISTRIBUCIÓN DE MENSAJES
// Recibe todos los mensajes y los manda al módulo correcto según tipo.
// ─────────────────────────────────────────────────────────────────────────────

function _manejarMensajeWS(mensaje) {
  switch (mensaje.tipo) {

    case 'frame':
      // Frame de video → módulo de video
      VideoFeed.mostrarFrame(mensaje.frame, mensaje.source);
      break;

    case 'sensor':
      // Lectura de sensores → panel de sensores
      SensorPanel.actualizar(mensaje.data);
      break;

    case 'detecciones':
      // Detección de enfermedad → agregar a la lista y al overlay del video
      mensaje.data.forEach(d => _agregarDeteccion(d));
      break;

    case 'bienvenida':
      console.log('[WS] Conectado a Agro Hawk');
      _actualizarEstadoWS(true);
      break;

    case 'pong':
      // Respuesta al ping — la conexión está viva
      break;
  }
}

function _actualizarEstadoWS(conectado) {
  STATE.wsConectado = conectado;
  const statusEl    = document.getElementById('ws-status');
  const labelEl     = document.getElementById('ws-label');

  if (conectado) {
    statusEl.classList.add('connected');
    labelEl.textContent = 'Conectado';
  } else {
    statusEl.classList.remove('connected');
    labelEl.textContent = 'Desconectado';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DETECCIONES
// ─────────────────────────────────────────────────────────────────────────────

function _agregarDeteccion(deteccion) {
  STATE.detecciones.push(deteccion);

  const lista = document.getElementById('lista-detecciones');

  // Al llegar la primera detección, quitar el mensaje "Sin detecciones"
  if (STATE.detecciones.length === 1) lista.innerHTML = '';

  const hora = new Date(deteccion.detectado_en).toLocaleTimeString('es-MX');

  const item = document.createElement('div');
  item.className = 'detection-item';
  item.innerHTML = `
    <div class="detection-top">
      <span class="detection-name">${deteccion.enfermedad.replace('_', ' ')}</span>
      <span class="detection-conf">${Math.round(deteccion.confianza * 100)}%</span>
    </div>
    <span class="detection-time">${hora}</span>
  `;

  // Agregar al inicio — el más reciente aparece arriba
  lista.prepend(item);

  // Actualizar contador del badge
  document.getElementById('badge-detecciones').textContent = STATE.detecciones.length;

  // Dibujar el rectángulo sobre el video
  DetectionOverlay.dibujar(deteccion);
}

function _limpiarDetecciones() {
  document.getElementById('lista-detecciones').innerHTML = '<p class="no-data">Sin detecciones</p>';
  document.getElementById('badge-detecciones').textContent = '0';
  DetectionOverlay.limpiar();
}

// ─────────────────────────────────────────────────────────────────────────────
// PANEL DE VUELO ACTIVO
// ─────────────────────────────────────────────────────────────────────────────

function _actualizarPanelVuelo(vuelo) {
  const zona = document.getElementById('select-zona').selectedOptions[0].text;
  const hora = new Date(vuelo.inicio).toLocaleTimeString('es-MX');

  document.getElementById('vuelo-info').innerHTML = `
    <div class="vuelo-data">
      <div class="vuelo-row"><span>Zona</span><span>${zona}</span></div>
      <div class="vuelo-row"><span>Cultivo</span><span>${vuelo.crop_type}</span></div>
      <div class="vuelo-row"><span>Inicio</span><span>${hora}</span></div>
      <div class="vuelo-row"><span>Estado</span><span style="color:var(--success)">● Activo</span></div>
    </div>
  `;
}

// ─────────────────────────────────────────────────────────────────────────────
// CARGA DE DATOS
// ─────────────────────────────────────────────────────────────────────────────

async function _cargarZonas() {
  try {
    const zonas  = await API.obtenerZonas();
    const select = document.getElementById('select-zona');

    select.innerHTML = '<option value="">Seleccionar zona...</option>';

    zonas.forEach(zona => {
      const opt        = document.createElement('option');
      opt.value        = zona.id;
      opt.textContent  = zona.nombre;
      opt.dataset.crop = zona.crop_type; // Se usa al iniciar el vuelo
      select.appendChild(opt);
    });

    _renderizarListaZonas(zonas);
  } catch (err) {
    console.error('[App] Error al cargar zonas:', err);
  }
}

async function _cargarReportes() {
  try {
    const reportes = await API.obtenerReportes();
    ReportModule.renderizarLista(reportes);
  } catch (err) {
    console.error('[App] Error al cargar reportes:', err);
  }
}

function _renderizarListaZonas(zonas) {
  const lista = document.getElementById('zonas-lista');
  if (!lista) return;

  if (zonas.length === 0) {
    lista.innerHTML = '<p class="no-data centered">No hay zonas creadas aún.</p>';
    return;
  }

  lista.innerHTML = zonas.map(z => `
    <div class="zona-card">
      <div class="zona-nombre">${z.nombre}</div>
      <span class="reporte-crop ${z.crop_type}">${z.crop_type}</span>
      <div style="margin-top:8px; font-size:13px; color:var(--text-muted)">
        ${z.hectareas ? z.hectareas + ' ha' : 'Superficie no definida'}
      </div>
    </div>
  `).join('');
}

async function _crearZona() {
  const nombre    = document.getElementById('zona-nombre').value.trim();
  const crop_type = document.getElementById('zona-crop').value;
  const hectareas = parseFloat(document.getElementById('zona-hectareas').value) || null;

  if (!nombre) { alert('El nombre de la zona es requerido.'); return; }

  try {
    await API.crearZona({ nombre, crop_type, hectareas });
    document.getElementById('zona-nombre').value    = '';
    document.getElementById('zona-hectareas').value = '';
    _cargarZonas();
  } catch (err) {
    console.error('[App] Error al crear zona:', err);
    alert('Error al crear la zona.');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// REGISTRO DE EVENTOS
// Todos los addEventListener en un solo lugar.
// Si quieres saber qué hace un botón, búscalo aquí.
// ─────────────────────────────────────────────────────────────────────────────

function _registrarEventos() {

  // Login
  document.getElementById('btn-login').addEventListener('click', async () => {
    const email    = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const errorEl  = document.getElementById('login-error');

    errorEl.classList.add('hidden');
    document.getElementById('btn-login').textContent = 'Ingresando...';

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });

    if (error) {
      errorEl.textContent = 'Correo o contraseña incorrectos.';
      errorEl.classList.remove('hidden');
      document.getElementById('btn-login').textContent = 'Ingresar';
      return;
    }

    await _cargarUsuario(data.user);
    _mostrarDashboard();
  });

  // Logout
  document.getElementById('btn-logout').addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    STATE.usuario = null;
    WS.desconectar();
    _mostrarLogin();
  });

  // Navegación sidebar — un solo listener para todos los botones
  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.addEventListener('click', () => _cambiarVista(btn.dataset.view));
  });

  // Vuelos
  document.getElementById('btn-iniciar-vuelo').addEventListener('click',   _iniciarVuelo);
  document.getElementById('btn-finalizar-vuelo').addEventListener('click', _finalizarVuelo);
  document.getElementById('btn-abortar-vuelo').addEventListener('click',   _abortarVuelo);

  // Reportes
  document.getElementById('btn-cargar-reportes').addEventListener('click', _cargarReportes);

  // Zonas
  document.getElementById('btn-crear-zona').addEventListener('click', _crearZona);

  // Enter en el campo de contraseña para hacer login
  document.getElementById('login-password').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('btn-login').click();
  });
}