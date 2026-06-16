// ─── Agro Hawk · videoFeed.js ─────────────────────────────────────────────────
//
// Maneja la visualización del stream de video del dron en tiempo real.
//
// ¿Cómo funciona el video?
// El backend recibe frames JPEG del dron y los transmite por WebSocket
// como strings en base64. Este módulo toma esos strings y los convierte
// en imágenes visibles en el <img id="video-feed"> del HTML.
//
// base64 es una forma de convertir datos binarios (como una imagen JPEG)
// a texto puro para poder transmitirlos por JSON/WebSocket.
// El navegador entiende: <img src="data:image/jpeg;base64,/9j/4AAQ...">
//
// Responsabilidades:
//   - Mostrar cada frame recibido en el <img>
//   - Actualizar el indicador de fuente (dron original o ESP32-CAM)
//   - Calcular y mostrar los FPS en tiempo real
//   - Mostrar/ocultar el placeholder cuando no hay stream
// ─────────────────────────────────────────────────────────────────────────────

const VideoFeed = (() => {

  // Referencias a los elementos del DOM
  // Las guardamos aquí para no buscarlas en el DOM en cada frame
  // (buscar en el DOM es lento si lo haces 30 veces por segundo)
  let _imgEl          = null;
  let _canvasEl       = null;
  let _placeholderEl  = null;
  let _sourceLabelEl  = null;

  // Estado del módulo
  let _activo         = false;
  let _frameCount     = 0;
  let _fpsInterval    = null;
  let _fpsUltimo      = 0;   // Frames en el último segundo
  let _fpsContador    = 0;   // Contador temporal

  // ── Inicializar referencias al DOM ──────────────────────────────────────────
  // Se llama una sola vez cuando el DOM está listo.
  // Separar esto del resto evita errores de "elemento no encontrado".

  function _init() {
    _imgEl         = document.getElementById('video-feed');
    _canvasEl      = document.getElementById('detection-canvas');
    _placeholderEl = document.getElementById('video-placeholder');
    _sourceLabelEl = document.getElementById('video-source');
  }

  // ── Mostrar un frame ────────────────────────────────────────────────────────
  // Esta es la función más importante del módulo.
  // app.js la llama cada vez que llega un mensaje tipo 'frame' del WebSocket.
  //
  // frame:  string base64 con la imagen JPEG
  // source: 'drone' o 'esp32' — para el indicador de fuente

  function mostrarFrame(frame, source) {
    if (!_imgEl) _init();

    if (!_activo) {
      // Primera vez que llega un frame — activar el stream
      _activar(source);
    }

    // Convertir base64 a URL de datos que el <img> puede mostrar
    // "data:image/jpeg;base64," + el string base64 = imagen visible
    _imgEl.src = `data:image/jpeg;base64,${frame}`;

    // Contar frames para calcular FPS
    _frameCount++;
    _fpsContador++;

    // Actualizar fuente si cambió (por ejemplo si el dron falló y
    // el sistema cambió automáticamente al ESP32-CAM)
    if (_sourceLabelEl && _sourceLabelEl.textContent !== source) {
      _sourceLabelEl.textContent = source === 'drone' ? 'Dron Ourlife M10' : 'ESP32-CAM';
    }
  }

  // ── Activar el stream ───────────────────────────────────────────────────────
  // Oculta el placeholder y muestra el video cuando llega el primer frame

  function _activar(source) {
    _activo = true;

    // Mostrar el <img>, ocultar el placeholder
    if (_imgEl)         _imgEl.style.display        = 'block';
    if (_placeholderEl) _placeholderEl.style.display = 'none';

    // Mostrar la fuente del stream
    if (_sourceLabelEl) {
      _sourceLabelEl.textContent = source === 'drone' ? 'Dron Ourlife M10' : 'ESP32-CAM';
    }

    // Ajustar el canvas para que coincida con el tamaño del video
    // Necesario para que el overlay de detecciones se dibuje en el lugar correcto
    _imgEl.onload = () => {
      if (_canvasEl) {
        _canvasEl.width  = _imgEl.clientWidth;
        _canvasEl.height = _imgEl.clientHeight;
      }
    };

    // Iniciar contador de FPS
    _iniciarContadorFPS();

    console.log(`[VideoFeed] Stream activado. Fuente: ${source}`);
  }

  // ── Contador de FPS ─────────────────────────────────────────────────────────
  // Cada segundo contamos cuántos frames llegaron.
  // Lo mostramos en el label de fuente: "ESP32-CAM · 24 FPS"

  function _iniciarContadorFPS() {
    _detenerContadorFPS();

    _fpsInterval = setInterval(() => {
      _fpsUltimo   = _fpsContador;
      _fpsContador = 0;

      if (_sourceLabelEl && _activo) {
        const fuente = _sourceLabelEl.textContent.split(' ·')[0]; // Quitar FPS anterior
        _sourceLabelEl.textContent = `${fuente} · ${_fpsUltimo} FPS`;
      }
    }, 1000);
  }

  function _detenerContadorFPS() {
    if (_fpsInterval) {
      clearInterval(_fpsInterval);
      _fpsInterval = null;
    }
  }

  // ── Detener el stream ───────────────────────────────────────────────────────
  // app.js llama a esto al finalizar o abortar un vuelo

  function detener() {
    _activo      = false;
    _frameCount  = 0;
    _fpsContador = 0;

    _detenerContadorFPS();

    // Ocultar el video y mostrar el placeholder de nuevo
    if (_imgEl) {
      _imgEl.style.display = 'none';
      _imgEl.src           = '';
      _imgEl.onload        = null;
    }

    if (_placeholderEl) {
      _placeholderEl.style.display = 'flex';
    }

    if (_sourceLabelEl) {
      _sourceLabelEl.textContent = '--';
    }

    // Limpiar el canvas de detecciones
    if (_canvasEl) {
      const ctx = _canvasEl.getContext('2d');
      ctx.clearRect(0, 0, _canvasEl.width, _canvasEl.height);
    }

    console.log(`[VideoFeed] Stream detenido. Total de frames: ${_frameCount}`);
  }

  // ── Estado del stream ───────────────────────────────────────────────────────

  function estaActivo() {
    return _activo;
  }

  function obtenerFPS() {
    return _fpsUltimo;
  }

  return {
    mostrarFrame,
    detener,
    estaActivo,
    obtenerFPS,
  };

})();

// Inicializar referencias al DOM cuando la página esté lista
document.addEventListener('DOMContentLoaded', () => {
  // Forzar que el placeholder use display:flex para centrar el contenido
  const placeholder = document.getElementById('video-placeholder');
  if (placeholder) placeholder.style.display = 'flex';
  placeholder.style.flexDirection = 'column';
  placeholder.style.alignItems    = 'center';
  placeholder.style.justifyContent = 'center';
});