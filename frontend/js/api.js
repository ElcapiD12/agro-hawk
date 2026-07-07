// ─── Agro Hawk · api.js ───────────────────────────────────────────────────────
//
// Todas las peticiones HTTP al backend viven aquí.
// Ningún otro archivo hace fetch() directamente.
//
// ¿Por qué centralizar las peticiones?
// Si el día de mañana cambias la URL del backend o agregas un header nuevo,
// lo cambias en un solo lugar y afecta toda la aplicación.
//
// Patrón: cada función es async y lanza un error si algo falla.
// app.js usa try/catch para manejar esos errores.
// ─────────────────────────────────────────────────────────────────────────────

const API = (() => {

  // URL base del backend — en desarrollo apunta a localhost
  // En producción cambiarías esto a tu URL real
  const BASE_URL = 'http://localhost:3000/api';

  // Token JWT de Supabase — se establece una vez al iniciar sesión
  // y se incluye automáticamente en todas las peticiones
  let _token = null;

  // ── Configuración del token ─────────────────────────────────────────────────
  function setToken(token) {
    _token = token;
  }

  // ── Función base de fetch ───────────────────────────────────────────────────
  // Todas las peticiones pasan por aquí.
  // Agrega el token, maneja errores y convierte la respuesta a JSON.

  async function _request(endpoint, options = {}) {
    const url = `${BASE_URL}${endpoint}`;

    const config = {
      headers: {
        'Content-Type': 'application/json',
        // Si hay token, lo incluye en cada request
        ..._token && { 'Authorization': `Bearer ${_token}` },
        // Incluir headers adicionales si los hay
        ...options.headers,
      },
      ...options,
    };

    const response = await fetch(url, config);

    // Si el servidor responde con error HTTP (400, 401, 500, etc.)
    // lanzamos un error con el mensaje del backend
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Error ${response.status}`);
    }

    return response.json();
  }

  // Atajos para los métodos HTTP más comunes
  const _get    = (endpoint)       => _request(endpoint, { method: 'GET' });
  const _post   = (endpoint, body) => _request(endpoint, { method: 'POST',  body: JSON.stringify(body) });
  const _patch  = (endpoint, body) => _request(endpoint, { method: 'PATCH', body: JSON.stringify(body) });

  // ─────────────────────────────────────────────────────────────────────────
// USUARIOS
// ─────────────────────────────────────────────────────────────────────────
async function cambiarContrasena(contrasena_actual, contrasena_nueva) {
  const res = await _post('/usuarios/cambiar-contrasena', { contrasena_actual, contrasena_nueva });
  return res;
}

async function obtenerUsuarios() {
  const res = await _get('/usuarios');
  return res.data;
}

async function crearUsuario(datos) {
  const res = await _post('/usuarios', datos);
  return res.data;
}

async function editarUsuario(userId, datos) {
  const res = await _patch(`/usuarios/${userId}`, datos);
  return res.data;
}

async function desactivarUsuario(userId) {
  const res = await _patch(`/usuarios/${userId}/desactivar`, {});
  return res.data;
}
  // Obtener el perfil extendido del usuario (nombre, rol, zona)
// Se llama justo después de autenticarse con Supabase
async function obtenerPerfilUsuario(userId) {
  // Usamos el cliente que ya existe en app.js
  // en lugar de crear uno nuevo
  if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) {
    throw new Error('Configuración de Supabase no encontrada');
  }

  // Validar configuración
  if (
    typeof window.SUPABASE_URL !== 'string' ||
    window.SUPABASE_URL.trim() === ''
  ) {
    throw new Error('SUPABASE_URL no está configurada correctamente.');
  }

  if (
    typeof window.SUPABASE_ANON_KEY !== 'string' ||
    window.SUPABASE_ANON_KEY.trim() === ''
  ) {
    throw new Error('SUPABASE_ANON_KEY no está configurada correctamente.');
  }

  const { createClient } = window.supabase;

  const sb = createClient(
    window.SUPABASE_URL,
    window.SUPABASE_ANON_KEY
  );

    const { data, error } = await window._supabaseClient
    .from('usuarios')
    .select('nombre, rol, zona_id, contrasena_temporal')
    .eq('id', userId)
    .single();

  if (error) throw new Error('Error al obtener perfil de usuario: ' + error.message);
  return data;
}

  // ─────────────────────────────────────────────────────────────────────────
  // VUELOS
  // ─────────────────────────────────────────────────────────────────────────

  // Iniciar un vuelo nuevo
  // Recibe: { zona_id, crop_type, bateria_inicio }
  // Devuelve: el objeto vuelo creado con su id
  async function iniciarVuelo(datos) {
    const res = await _post('/vuelos', datos);
    return res.data;
  }

  // Finalizar un vuelo — genera el reporte automáticamente
  // Devuelve: { vuelo, reporte }
  async function finalizarVuelo(vueloId, bateria_fin = 0) {
    const res = await _patch(`/vuelos/${vueloId}/finalizar`, { bateria_fin });
    return res.data;
  }

  // Abortar un vuelo sin generar reporte
  async function abortarVuelo(vueloId) {
    const res = await _patch(`/vuelos/${vueloId}/abortar`, {});
    return res.data;
  }

  // Obtener lista de vuelos (filtrada por zona si es agrónomo)
  async function obtenerVuelos() {
    const res = await _get('/vuelos');
    return res.data;
  }

  // Obtener detecciones de un vuelo específico
  async function obtenerDetecciones(vueloId) {
    const res = await _get(`/vuelos/${vueloId}/detecciones`);
    return res.data;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // SENSORES
  // ─────────────────────────────────────────────────────────────────────────

  // Obtener la última lectura de sensores de un vuelo
  async function obtenerUltimaLectura(vueloId) {
    const res = await _get(`/sensores/ultima/${vueloId}`);
    return res.data;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // REPORTES
  // ─────────────────────────────────────────────────────────────────────────

  // Obtener todos los reportes
  async function obtenerReportes() {
    const res = await _get('/reportes');
    return res.data;
  }

  // Obtener detalle completo de un reporte (incluye detecciones y sensores)
  async function obtenerReporte(reporteId) {
    const res = await _get(`/reportes/${reporteId}`);
    return res.data;
  }

  // Marcar un reporte como revisado (solo admin)
  async function revisarReporte(reporteId) {
    const res = await _patch(`/reportes/${reporteId}/revisar`, {});
    return res.data;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // ZONAS
  // ─────────────────────────────────────────────────────────────────────────

  // Obtener todas las zonas disponibles
  async function obtenerZonas() {
    const res = await _get('/zonas');
    return res.data;
  }

  // Crear una zona nueva (solo admin)
  // Recibe: { nombre, crop_type, hectareas }
  async function crearZona(datos) {
    const res = await _post('/zonas', datos);
    return res.data;
  }

  // Obtener historial de vuelos de una zona
  async function obtenerHistorialZona(zonaId) {
    const res = await _get(`/zonas/${zonaId}/historial`);
    return res.data;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // HEALTH CHECK
  // Útil para verificar si el servidor está corriendo antes de operar
  // ─────────────────────────────────────────────────────────────────────────

  async function verificarServidor() {
    try {
      const res = await _get('/health');
      return res.ok === true;
    } catch {
      return false;
    }
  }

  // ── Exponer solo las funciones públicas ─────────────────────────────────────
  // Las funciones que empiezan con _ son privadas (solo dentro de este módulo).
  // El exterior solo puede usar lo que está en el return.
  return {
    setToken,
    obtenerPerfilUsuario,
    iniciarVuelo,
    finalizarVuelo,
    abortarVuelo,
    obtenerVuelos,
    obtenerDetecciones,
    obtenerUltimaLectura,
    obtenerReportes,
    obtenerReporte,
    revisarReporte,
    obtenerZonas,
    crearZona,
    obtenerHistorialZona,
    verificarServidor,
    obtenerUsuarios,
    crearUsuario,
    editarUsuario,
    desactivarUsuario,
    cambiarContrasena,
  };

})(); // <-- IIFE: se ejecuta inmediatamente y devuelve el objeto API