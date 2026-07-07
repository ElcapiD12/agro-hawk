// ─── Agro Hawk · Servicio de Stream ──────────────────────────────────────────
// Gestiona la captura de video del dron.
// Intenta primero el stream del Ourlife M10.
// Si falla, cae automáticamente al ESP32-CAM (plan B).

const http  = require('http');
const { DRONE, AI } = require('../config/constants');

let frameCount     = 0;
let activeSource   = null; // 'drone' | 'esp32' | null
let onFrameCallback = null;
let activeRequest  = null; 
let activeResponse = null;

// ── Conectar al stream ────────────────────────────────────────────────────────

function conectar(onFrame) {
  console.log('[Stream] conectar() llamado — intentando', DRONE.STREAM_URL_PRIMARY);  // ← agrega esto
  onFrameCallback = onFrame;
  _intentarConexion(DRONE.STREAM_URL_PRIMARY, 'drone');
}

function _intentarConexion(url, source) {
  console.log(`[Stream] Intentando conectar a ${source}: ${url}`);

  let conectado = false;

  const timeoutId = setTimeout(() => {
    if (!conectado) {
      req.destroy();
      _manejarFallo(source, url);
    }
  }, DRONE.CONNECTION_TIMEOUT_MS);

  const req = http.get(url, (res) => {
  conectado = true;
  clearTimeout(timeoutId);
  activeResponse = res;  //  guardar referencia

  if (res.statusCode !== 200) {
    req.destroy();
    _manejarFallo(source, url);
    return;
  }
  console.log(`[Stream] Conectado a ${source} — status ${res.statusCode}`);
  activeSource = source;
  _procesarRespuesta(res);
});

activeRequest = req;  // guardar referencia

  req.on('error', () => {
    clearTimeout(timeoutId);
    if (!conectado) _manejarFallo(source, url);
  });
}

function _manejarFallo(source, url) {
  console.warn(`[Stream] No se pudo conectar a ${source} (${url})`);

  // Si falló el dron principal, intentar con el ESP32-CAM
  if (source === 'drone') {
    console.log('[Stream] Cambiando a plan B: ESP32-CAM...');
    _intentarConexion(DRONE.STREAM_URL_FALLBACK, 'esp32');
  } else {
    console.error('[Stream] Ambas fuentes de video fallaron.');
    activeSource = null;
  }
}

// ── Procesar el stream MJPEG ──────────────────────────────────────────────────
// Un stream MJPEG es una secuencia continua de imágenes JPEG separadas por boundary markers.
// Aquí extraemos cada frame individualmente.

function _procesarRespuesta(res) {
  let buffer = Buffer.alloc(0);

  // Marcadores de inicio y fin de cada frame JPEG
  const JPEG_START = Buffer.from([0xFF, 0xD8]);
  const JPEG_END   = Buffer.from([0xFF, 0xD9]);

  res.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);

    // Buscar frames JPEG completos dentro del buffer
    let startIdx = buffer.indexOf(JPEG_START);
    while (startIdx !== -1) {
      const endIdx = buffer.indexOf(JPEG_END, startIdx + 2);
      if (endIdx === -1) break; // Frame incompleto, esperar más datos

      // Extraer el frame completo
      const frame = buffer.slice(startIdx, endIdx + 2);
      buffer = buffer.slice(endIdx + 2);

      _procesarFrame(frame);

      startIdx = buffer.indexOf(JPEG_START);
    }
  });

  res.on('end', () => {
  if (activeSource === null) return;  // 👈 fue desconectado intencionalmente, no reconectar
  console.warn('[Stream] Conexión cerrada. Reconectando...');
  setTimeout(() => _intentarConexion(
    activeSource === 'drone' ? DRONE.STREAM_URL_PRIMARY : DRONE.STREAM_URL_FALLBACK,
    activeSource
  ), 2000);
});

  res.on('error', (err) => {
    console.error('[Stream] Error en stream:', err.message);
  });
}

// ── Procesar cada frame ───────────────────────────────────────────────────────
function _procesarFrame(frameBuffer) {
  frameCount++;
  if (frameCount === 1 || frameCount % 30 === 0) {
    console.log(`[Stream] Frame #${frameCount} recibido — ${frameBuffer.length} bytes`);  // ← agrega esto
  }

  // Convertir a base64 para transmitir al dashboard vía WebSocket
  const frameBase64 = frameBuffer.toString('base64');

  // Llamar al callback con el frame para que el server lo retransmita
  if (onFrameCallback) {
    onFrameCallback({
      frame:     frameBase64,
      frameNum:  frameCount,
      // Solo enviar al modelo de IA cada N frames para no saturar
      sendToAI:  frameCount % AI.FRAME_INTERVAL === 0,
      source:    activeSource,
      timestamp: new Date().toISOString(),
    });
  }
}

// ── Estado del stream ─────────────────────────────────────────────────────────

function obtenerEstado() {
  return {
    activo:     activeSource !== null,
    fuente:     activeSource,
    frames:     frameCount,
  };
}

function desconectar() {
  activeSource    = null;
  frameCount      = 0;
  onFrameCallback = null;

  // 👈 destruir conexión HTTP activa
  if (activeResponse) {
    activeResponse.destroy();
    activeResponse = null;
  }
  if (activeRequest) {
    activeRequest.destroy();
    activeRequest = null;
  }

  console.log('[Stream] Desconectado.');
}

module.exports = { conectar, desconectar, obtenerEstado };
