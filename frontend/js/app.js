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
// ── Sonidos del Sistema ───────────────────────────────────────────────────────
const audioBeep  = new Audio('sounds/beep.mp3');
const audioAbort = new Audio('sounds/abort.mp3');

const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window._supabaseClient = supabaseClient; // ── Estado global ─────────────────────────────────────────────────────────────
// Toda la información del momento actual vive aquí en un solo objeto.
// Ningún otro archivo modifica esto directamente.
const REFERENCIA_CULTIVO = {
  fresa:  { distancia_surcos: [0.8, 1.0], altitud_vuelo: '3 - 4 metros', velocidad_monitoreo: '3 - 4 m/s' },
  tomate: { distancia_surcos: [1.2, 1.6], altitud_vuelo: '6 - 8 metros', velocidad_monitoreo: '4 - 5 m/s' },
};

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
function _mostrarCambiarPass() {
  document.getElementById('screen-login').classList.add('hidden');
  document.getElementById('screen-cambiar-pass').classList.remove('hidden');
  document.getElementById('screen-dashboard').classList.add('hidden');
}
 

function _validarRequisitos(pass) {
  const longitud  = pass.length >= 8;
  const mayuscula = /[A-Z]/.test(pass);
  const numero    = /[0-9]/.test(pass);

  const ok       = '● ';
  const no       = '○ ';
  const colorOk  = 'var(--success)';
  const colorNo  = 'var(--text-muted)';

  const reqLong = document.getElementById('req-longitud');
  const reqMay  = document.getElementById('req-mayuscula');
  const reqNum  = document.getElementById('req-numero');

  if (reqLong) { reqLong.textContent = (longitud  ? ok : no) + 'Mínimo 8 caracteres';   reqLong.style.color = longitud  ? colorOk : colorNo; }
  if (reqMay)  { reqMay.textContent  = (mayuscula ? ok : no) + 'Al menos una mayúscula'; reqMay.style.color  = mayuscula ? colorOk : colorNo; }
  if (reqNum)  { reqNum.textContent  = (numero    ? ok : no) + 'Al menos un número';     reqNum.style.color  = numero    ? colorOk : colorNo; }

  return longitud && mayuscula && numero;
}

function reproducirSonido(audio) {
  if (!audio) return;
  audio.currentTime = 0; // Reiniciar audio si ya estaba sonando
  audio.play().catch(error => {
    console.warn("[Audio] El navegador bloqueó la reproducción automática hasta interactuar con la pantalla:", error);
  });
}



document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('screen-cambiar-pass').classList.add('hidden');
  document.getElementById('screen-dashboard').classList.add('hidden');

  const { data: { session } } = await supabaseClient.auth.getSession();

  if (session) {
    await _cargarUsuario(session.user);
    
    if (STATE.usuario.tienePassTemporal) {
      _mostrarCambiarPass();
    } else {
      _mostrarDashboard();
    }
  } else {
    _mostrarLogin();
  }

  _registrarEventos();
});


function _calcularHectareas() {
  const largo = parseFloat(document.getElementById('zona-largo').value) || 0;
  const ancho = parseFloat(document.getElementById('zona-ancho').value) || 0;
  if (largo > 0 && ancho > 0) {
    const ha = (largo * ancho / 10000).toFixed(4);
    document.getElementById('zona-hectareas').value = ha;
  }
}

function _actualizarRecomendacionZona() {
  const crop = document.getElementById('zona-crop').value;
  const ref  = REFERENCIA_CULTIVO[crop];
  const el   = document.getElementById('zona-recomendacion');
  if (!el || !ref) return;

  el.innerHTML = `Referencia para <strong>${crop}</strong>: Distancia entre surcos <strong>${ref.distancia_surcos[0]}–${ref.distancia_surcos[1]} m</strong> · Altitud de vuelo <strong>${ref.altitud_vuelo}</strong> · Velocidad de monitoreo <strong>${ref.velocidad_monitoreo}</strong>`;

  _validarDistanciaSurcos();
}

function _validarDistanciaSurcos() {
  const crop  = document.getElementById('zona-crop').value;
  const ref   = REFERENCIA_CULTIVO[crop];
  const input = document.getElementById('zona-distancia-surcos');
  const valor = parseFloat(input.value);

  if (!ref || isNaN(valor)) { input.style.borderColor = ''; return; }

  const [min, max] = ref.distancia_surcos;
  const fueraDeRango = valor < min || valor > max;
  input.style.borderColor = fueraDeRango ? 'var(--danger, #f87171)' : '';
  input.title = fueraDeRango ? `Fuera del rango recomendado (${min}–${max} m para ${crop})` : '';
}
// ─────────────────────────────────────────────────────────────────────────────
// AUTENTICACIÓN
// ─────────────────────────────────────────────────────────────────────────────

async function _cargarUsuario(authUser) {
  // Obtener perfil extendido del usuario (rol, zona) desde Supabase
  const perfil = await API.obtenerPerfilUsuario(authUser.id);

  STATE.usuario = {
  id:                authUser.id,
  email:             authUser.email,
  nombre:            perfil?.nombre  || authUser.email,
  rol:               perfil?.rol     || 'agronomo',
  zona_id:           perfil?.zona_id || null,
  tienePassTemporal: perfil?.contrasena_temporal !== null && 
                     perfil?.contrasena_temporal !== undefined &&
                     perfil?.contrasena_temporal !== '',
  token:             (await supabaseClient.auth.getSession()).data.session.access_token,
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

async function _mostrarDashboard() {
  document.getElementById('screen-login').classList.add('hidden');
  document.getElementById('screen-cambiar-pass').classList.add('hidden'); 
  document.getElementById('screen-dashboard').classList.remove('hidden');

  WS.conectar(STATE.usuario.token, _manejarMensajeWS);
  _cargarZonas();
  await _verificarVueloActivo();
}

async function _verificarVueloActivo() {
  try {
    const vuelos = await API.obtenerVuelos();
    const vueloActivo = vuelos.find(v => v.estado === 'activo');

    if (vueloActivo) {
      // Restaurar el estado del vuelo en el dashboard
      STATE.vueloActivo = vueloActivo;
      STATE.vueloId     = vueloActivo.id;

      // Cambiar botones como si el vuelo hubiera sido iniciado ahorita
      document.getElementById('btn-iniciar-vuelo').classList.add('hidden');
      document.getElementById('btn-finalizar-vuelo').classList.remove('hidden');
      document.getElementById('btn-abortar-vuelo').classList.remove('hidden');
      document.getElementById('select-zona').disabled = true;

      _actualizarPanelVuelo(vueloActivo);

      console.log('[App] Vuelo activo restaurado:', vueloActivo.id);
    }
  } catch (err) {
    console.error('[App] Error al verificar vuelo activo:', err);
  }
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
  if (nombreVista === 'control-dron') ControlDron.inicializar();
  if (nombreVista === 'usuarios') UsuariosModule.cargar();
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

  const opcion    = document.getElementById('select-zona').selectedOptions[0];
  const crop_type = opcion.dataset.crop || 'fresa';

  const btnIniciar = document.getElementById('btn-iniciar-vuelo');
  if (btnIniciar.disabled) return; // evita doble clic
  btnIniciar.disabled = true;
  btnIniciar.textContent = 'Verificando condiciones...';

  try {
    // ── Precheck de sensores reales ─────────────────────────────────────
    const cond = await API.obtenerCondiciones();

    if (!cond.apto) {
      // 🔊 Reproduce abort.mp3 cuando las condiciones no sean aptas
      reproducirSonido(audioAbort);
      
      SensorPanel.manejarAlertaWS({
        tipo: 'viento_alto',
        mensaje: 'Vuelo abortado: ' + (cond.razones ? cond.razones.join(' ') : (cond.razon || 'condiciones no aptas')),
        campo: crop_type
      });
      return;
    }

    // ── Cuenta regresiva ─────────────────────────────────────────────────
    btnIniciar.textContent = 'Despegando...';
    await _cuentaRegresiva(5);

    // ── Crear el vuelo ──────────────────────────────────────────────────
    const vuelo = await API.iniciarVuelo({ zona_id, crop_type, bateria_inicio: 100 });

    STATE.vueloActivo = vuelo;
    STATE.vueloId     = vuelo.id;
    STATE.detecciones = [];

    // ── Conectar el feed de cámara simulado ─────────────────────────────
    const videoFeed = document.getElementById('video-feed');
    const videoPh   = document.getElementById('video-placeholder');
    const videoSrc  = document.getElementById('video-source');
    videoFeed.src = 'http://localhost:8080/video';
    videoFeed.style.display = 'block';
    if (videoPh) videoPh.style.display = 'none';
    if (videoSrc) videoSrc.textContent = 'SIMULADO';

    btnIniciar.classList.add('hidden');
    document.getElementById('btn-finalizar-vuelo').classList.remove('hidden');
    document.getElementById('btn-abortar-vuelo').classList.remove('hidden');
    document.getElementById('select-zona').disabled = true;

    _actualizarPanelVuelo(vuelo);
    _limpiarDetecciones();

    console.log('[App] Vuelo iniciado:', vuelo.id);
  } catch (err) {
    console.error('[App] Error al iniciar vuelo:', err);
    alert('Error al iniciar el vuelo. Verifica la conexión con el servidor.');
  } finally {
    btnIniciar.disabled = false;
    btnIniciar.textContent = '▶ Iniciar Vuelo';
  }
}

function _cuentaRegresiva(segundos) {
  return new Promise(resolve => {
    const el = document.getElementById('countdown-display');
    let n = segundos;
    el.style.display = 'flex';
    el.textContent = n;

    // 🔊 Reproduce beep.mp3 al iniciar el conteo/despegue
    reproducirSonido(audioBeep);

    const interval = setInterval(() => {
      n--;
      if (n <= 0) {
        clearInterval(interval);
        el.style.display = 'none';
        resolve();
      } else {
        el.textContent = n;
      }
    }, 1000);
  });
}

async function _finalizarVuelo() {
  if (!STATE.vueloId) return;

  if (!confirm('¿Finalizar el vuelo y generar el reporte automático?')) return;

  try {
    const resultado = await API.finalizarVuelo(STATE.vueloId);

    _resetearEstadoVuelo();
    _cambiarVista('reportes'); // ← muestra el reporte recién generado directamente

    console.log('[App] Vuelo finalizado. Reporte:', resultado.reporte.id);
  } catch (err) {
    console.error('[App] Error al finalizar vuelo:', err);
    alert('Error al finalizar el vuelo.');
  }
}

async function _abortarVuelo() {
  if (!STATE.vueloId) return;

  if (!confirm('⚠️ ¿Abortar el vuelo? Se perderán las detecciones no guardadas.')) return;

  // 🔊 Reproduce abort.mp3 al presionar abortar
  reproducirSonido(audioAbort);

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

  // ← agregar: limpiar el feed de video simulado
  const videoFeed = document.getElementById('video-feed');
  const videoPh   = document.getElementById('video-placeholder');
  const videoSrc  = document.getElementById('video-source');
  if (videoFeed) { videoFeed.src = ''; videoFeed.style.display = 'none'; }
  if (videoPh)   videoPh.style.display = 'flex';
  if (videoSrc)  videoSrc.textContent = '--';

  VideoFeed.detener();
  ControlDron.detener();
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
      ControlDron.actualizarVideo(mensaje.frame, mensaje.source);
      break;

    case 'sensor':
      // Lectura de sensores → panel de sensores
      SensorPanel.actualizar(mensaje.data);
      break;

    case 'detecciones':
      // Detección de enfermedad → agregar a la lista y al overlay del video
      mensaje.data.forEach(d => _agregarDeteccion(d));
      break;

      case 'alerta':
      SensorPanel.manejarAlertaWS(mensaje.data);
      break;

    case 'bienvenida':
      console.log('[WS] Conectado a Agro Hawk');
      _actualizarEstadoWS(true);
      break;

    case 'pong':
      // Respuesta al ping — la conexión está viva
      break;
    case 'vuelo_abortado':
  reproducirSonido(audioAbort); // 🔊 Reproduce abort.mp3 si se aborta de forma remota
  Simulador.manejarAbortoRemoto(mensaje.data);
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

_actualizarRecomendacionZona();

async function _cargarReportes() {
  console.log('[DEBUG] _cargarReportes fue llamada');
  try {
    // 1. Ahora 'respuesta' contiene { ok, reportes, historialPorZona }
    const respuesta = await API.obtenerReportes();

    // 2. Le pasamos toda la respuesta a la vista
    ReportModule.renderizarVista(respuesta);

  } catch (err) {
    console.error('[App] Error al cargar reportes:', err);
    const contenedor = document.getElementById('reportes-container');
    if (contenedor) {
      contenedor.innerHTML = `<div class="empty-state">Error al cargar los reportes. Consulta la consola.</div>`;
    }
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
    <div class="zona-card" data-id="${z.id}" style="cursor:pointer;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px;">
        <div class="zona-nombre">${z.nombre}</div>
        <span class="reporte-crop ${z.crop_type}">${z.crop_type}</span>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:8px;">
        <div style="background:var(--bg-input); border-radius:4px; padding:8px; text-align:center;">
          <div style="font-family:var(--font-display); font-size:20px; color:var(--accent);">
            ${z.hectareas ? z.hectareas + ' ha' : '--'}
          </div>
          <div style="font-size:10px; color:var(--text-muted); text-transform:uppercase; letter-spacing:1px;">
            Superficie
          </div>
        </div>
        <div style="background:var(--bg-input); border-radius:4px; padding:8px; text-align:center;">
          <div style="font-family:var(--font-display); font-size:20px; color:var(--accent);">
            ${z.num_surcos || '--'}
          </div>
          <div style="font-size:10px; color:var(--text-muted); text-transform:uppercase; letter-spacing:1px;">
            Surcos
          </div>
        </div>
        <div style="background:var(--bg-input); border-radius:4px; padding:8px; text-align:center;">
          <div style="font-family:var(--font-display); font-size:20px; color:var(--accent);">
            ${z.distancia_surcos ? z.distancia_surcos + 'm' : '--'}
          </div>
          <div style="font-size:10px; color:var(--text-muted); text-transform:uppercase; letter-spacing:1px;">
            Dist. surcos
          </div>
        </div>
        <div style="background:var(--bg-input); border-radius:4px; padding:8px; text-align:center;">
          <div style="font-family:var(--font-display); font-size:20px; color:var(--accent);">
            ${z.num_surcos && z.distancia_surcos 
              ? (z.num_surcos * z.distancia_surcos).toFixed(1) + 'm' 
              : '--'}
          </div>
          <div style="font-size:10px; color:var(--text-muted); text-transform:uppercase; letter-spacing:1px;">
            Ancho total
          </div>
        </div>
      </div>
    </div>
  `).join('');

  // Clic en tarjeta → ver detalle de la zona
  lista.querySelectorAll('.zona-card').forEach(card => {
    card.addEventListener('click', () => {
      _verDetalleZona(card.dataset.id, zonas);
    });
  });
}

async function _verDetalleZona(zonaId, zonas) {
  const zona = zonas.find(z => z.id === zonaId);
  if (!zona) return;

  // Obtener historial de vuelos de la zona
  let historial = [];
  try {
    historial = await API.obtenerHistorialZona(zonaId);
  } catch (err) {
    console.error('[App] Error al obtener historial:', err);
  }

  // Crear modal de detalle
  document.getElementById('zona-modal')?.remove();

  const modal = document.createElement('div');
  modal.id    = 'zona-modal';
  modal.style.cssText = `
    position:fixed; inset:0; z-index:1000;
    background:rgba(0,0,0,0.88);
    display:flex; align-items:center; justify-content:center;
    padding:20px;
  `;

  modal.innerHTML = `
    <div style="
      background:var(--bg-panel); border:1px solid var(--border-light);
      border-radius:10px; width:100%; max-width:620px;
      max-height:85vh; overflow-y:auto;
    ">
      <!-- Header -->
      <div style="
        display:flex; justify-content:space-between; align-items:center;
        padding:20px 24px 16px; border-bottom:1px solid var(--border);
      ">
        <div>
          <h2 style="font-family:var(--font-display); font-size:24px; letter-spacing:3px; color:var(--text-primary);">
            ${zona.nombre.toUpperCase()}
          </h2>
          <span class="reporte-crop ${zona.crop_type}" style="margin-top:4px; display:inline-block;">
            ${zona.crop_type}
          </span>
        </div>
        <button id="cerrar-zona-modal" style="background:none;border:none;color:var(--text-muted);font-size:22px;cursor:pointer;">✕</button>
      </div>

      <div style="padding:20px 24px; display:flex; flex-direction:column; gap:16px;">

        <!-- Métricas del campo -->
        <div>
          <div style="font-family:var(--font-display); font-size:12px; letter-spacing:2px; color:var(--text-secondary); margin-bottom:10px;">
            CONFIGURACIÓN DEL CAMPO
          </div>
          <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px;">
          ${_statZona('Largo', zona.largo ? zona.largo + 'm' : '--')}
          ${_statZona('Ancho', zona.ancho ? zona.ancho + 'm' : '--')}
          ${_statZona('Surcos', zona.num_surcos || '--')}
          ${_statZona('Dist. surcos', zona.distancia_surcos ? zona.distancia_surcos + 'm' : '--')}
        </div>
        </div>

        <!-- Valores recomendados según cultivo -->
        <div style="...">
          <div style="font-weight:600; color:var(--text-primary); margin-bottom:4px;">
             Referencia para ${zona.crop_type}
          </div>
          ${(() => {
            const ref = REFERENCIA_CULTIVO[zona.crop_type];
            return ref ? `Distancia entre surcos recomendada: <strong>${ref.distancia_surcos[0]} - ${ref.distancia_surcos[1]} m</strong><br>
               Altitud de vuelo recomendada: <strong>${ref.altitud_vuelo}</strong><br>
               Velocidad de monitoreo: <strong>${ref.velocidad_monitoreo}</strong>` : 'Sin referencia disponible.';
          })()}
        </div>

        <!-- Historial de vuelos -->
        <div>
          <div style="font-family:var(--font-display); font-size:12px; letter-spacing:2px; color:var(--text-secondary); margin-bottom:10px;">
            HISTORIAL DE VUELOS (${historial.length})
          </div>
          ${historial.length === 0 
            ? '<p class="no-data">Sin vuelos registrados en esta zona.</p>'
            : historial.map(v => `
                <div style="
                  display:flex; justify-content:space-between; align-items:center;
                  padding:10px; background:var(--bg-card); border-radius:6px;
                  margin-bottom:6px; font-size:13px; border:1px solid var(--border);
                ">
                  <div>
                    <div style="color:var(--text-primary); font-weight:500;">
                      ${new Date(v.inicio).toLocaleDateString('es-MX', { day:'2-digit', month:'short', year:'numeric' })}
                    </div>
                    <div style="color:var(--text-muted); font-size:11px; margin-top:2px;">
                      ${new Date(v.inicio).toLocaleTimeString('es-MX')}
                    </div>
                  </div>
                  <div style="text-align:right;">
                    <div style="color:${v.estado === 'completado' ? 'var(--success)' : v.estado === 'abortado' ? 'var(--danger)' : 'var(--amber)'}; font-size:12px;">
                      ● ${v.estado}
                    </div>
                    ${v.reportes?.[0] ? `
                      <div style="color:var(--text-muted); font-size:11px; margin-top:2px;">
                        ${v.reportes[0].total_detecciones} detecciones
                      </div>
                    ` : ''}
                  </div>
                </div>
              `).join('')
          }
        </div>

      </div>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById('cerrar-zona-modal')?.addEventListener('click', () => modal.remove());
  modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
}

function _statZona(label, valor) {
  return `
    <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:6px; padding:12px; text-align:center;">
      <div style="font-family:var(--font-display); font-size:22px; color:var(--accent);">${valor}</div>
      <div style="font-size:10px; color:var(--text-muted); text-transform:uppercase; letter-spacing:1px; margin-top:4px;">${label}</div>
    </div>
  `;
}

async function _crearZona() {
  const nombre           = document.getElementById('zona-nombre').value.trim();
  const crop_type        = document.getElementById('zona-crop').value;
  const hectareas        = parseFloat(document.getElementById('zona-hectareas').value) || null;
  const num_surcos       = parseInt(document.getElementById('zona-surcos').value) || 6;
  const distancia_surcos = parseFloat(document.getElementById('zona-distancia-surcos').value) || 1.0;
  const largo            = parseFloat(document.getElementById('zona-largo').value) || null;
  const ancho            = parseFloat(document.getElementById('zona-ancho').value) || null;

  if (!nombre) { alert('El nombre de la zona es requerido.'); return; }
  if (!largo || !ancho) { alert('El largo y ancho del campo son requeridos.'); return; }

  try {
    await API.crearZona({ nombre, crop_type, hectareas, num_surcos, distancia_surcos, largo, ancho });

    // Limpiar formulario
    document.getElementById('zona-nombre').value           = '';
    document.getElementById('zona-hectareas').value        = '';
    document.getElementById('zona-surcos').value           = '';
    document.getElementById('zona-distancia-surcos').value = '';
    document.getElementById('zona-largo').value            = '';
    document.getElementById('zona-ancho').value            = '';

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

  // ── Login ────────────────────────────────────────────────────────────────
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

    // Verificar si debe cambiar contraseña antes de entrar al dashboard
    if (STATE.usuario.tienePassTemporal) {
      _mostrarCambiarPass();
    } else {
      _mostrarDashboard();
    }
  });

  // Enter en contraseña
  document.getElementById('login-password').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('btn-login').click();
  });

  // ── Logout ───────────────────────────────────────────────────────────────
  document.getElementById('btn-logout').addEventListener('click', async () => {
    await supabaseClient.auth.signOut();

    STATE.usuario      = null;
    STATE.vueloActivo  = null;
    STATE.vueloId      = null;
    STATE.detecciones  = [];
    STATE.wsConectado  = false;

    document.querySelectorAll('.admin-only').forEach(el => el.classList.add('hidden'));

    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => {
      v.classList.remove('active');
      v.classList.add('hidden');
    });
    document.querySelector('[data-view="monitor"]')?.classList.add('active');
    document.getElementById('view-monitor')?.classList.remove('hidden');
    document.getElementById('view-monitor')?.classList.add('active');

    WS.desconectar();
    _mostrarLogin();
  });

  // ── Cambiar contraseña temporal ───────────────────────────────────────────
  document.getElementById('cp-nueva')?.addEventListener('input', (e) => {
    _validarRequisitos(e.target.value);
  });

  document.getElementById('btn-cambiar-pass')?.addEventListener('click', async () => {
    const actual    = document.getElementById('cp-actual').value;
    const nueva     = document.getElementById('cp-nueva').value;
    const confirmar = document.getElementById('cp-confirmar').value;
    const errorEl   = document.getElementById('cp-error');

    errorEl.classList.add('hidden');

    if (!actual || !nueva || !confirmar) {
      errorEl.textContent = 'Todos los campos son requeridos.';
      errorEl.classList.remove('hidden');
      return;
    }

    if (nueva !== confirmar) {
      errorEl.textContent = 'Las contraseñas no coinciden.';
      errorEl.classList.remove('hidden');
      return;
    }

    if (!_validarRequisitos(nueva)) {
      errorEl.textContent = 'La contraseña no cumple los requisitos mínimos.';
      errorEl.classList.remove('hidden');
      return;
    }

    try {
      document.getElementById('btn-cambiar-pass').textContent = 'Guardando...';
      await API.cambiarContrasena(actual, nueva);

      // Refrescar sesión porque el token cambió
      const { data: refreshData } = await supabaseClient.auth.refreshSession();

      if (refreshData?.session) {
        API.setToken(refreshData.session.access_token);
        STATE.usuario.token = refreshData.session.access_token;
      } else {
        // Si no puede refrescar, hacer login automático con la nueva contraseña
        const { data: loginData } = await supabaseClient.auth.signInWithPassword({
          email:    STATE.usuario.email,
          password: nueva,
        });
        if (loginData?.session) {
          API.setToken(loginData.session.access_token);
          STATE.usuario.token = loginData.session.access_token;
        }
      }

      STATE.usuario.tienePassTemporal = false;
      document.getElementById('screen-cambiar-pass').classList.add('hidden');
      _mostrarDashboard();

    } catch (err) {
      errorEl.textContent = err.message || 'Error al cambiar la contraseña.';
      errorEl.classList.remove('hidden');
      document.getElementById('btn-cambiar-pass').textContent = 'Establecer contraseña y continuar';
    }
  });

  // ── Navegación sidebar ────────────────────────────────────────────────────
  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.addEventListener('click', () => _cambiarVista(btn.dataset.view));
  });

  // ── Vuelos ────────────────────────────────────────────────────────────────
  document.getElementById('btn-iniciar-vuelo').addEventListener('click',   _iniciarVuelo);
  document.getElementById('btn-finalizar-vuelo').addEventListener('click', _finalizarVuelo);
  document.getElementById('btn-abortar-vuelo').addEventListener('click',   _abortarVuelo);

  // ── Reportes ──────────────────────────────────────────────────────────────
  document.getElementById('btn-cargar-reportes').addEventListener('click', _cargarReportes);

  // ── Zonas ─────────────────────────────────────────────────────────────────
  document.getElementById('btn-crear-zona').addEventListener('click', _crearZona);
  document.getElementById('zona-largo')?.addEventListener('input', _calcularHectareas);
  document.getElementById('zona-ancho')?.addEventListener('input', _calcularHectareas);
  document.getElementById('zona-crop')?.addEventListener('change', _actualizarRecomendacionZona);
  document.getElementById('zona-distancia-surcos')?.addEventListener('input', _validarDistanciaSurcos);
  // ── Usuarios ──────────────────────────────────────────────────────────────
  document.getElementById('btn-nuevo-usuario')?.addEventListener('click', () => {
    UsuariosModule.abrirModalCrear();
  
  
  });
}