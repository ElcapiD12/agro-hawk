// ─── Agro Hawk · detectionOverlay.js ─────────────────────────────────────────
//
// Dibuja los rectángulos de detección de enfermedades sobre el video.
//
// ¿Cómo funciona el overlay?
// Cuando el modelo YOLOv8 detecta una enfermedad en un frame, devuelve
// las coordenadas del área afectada (x, y, ancho, alto).
// Este módulo toma esas coordenadas y dibuja un rectángulo en el <canvas>
// que está superpuesto sobre el <img> del video.
//
// Las coordenadas que llegan del backend son relativas al frame original
// (por ejemplo 0.0 a 1.0 en proporción). Aquí las convertimos a píxeles
// reales del canvas para que el rectángulo quede exactamente sobre la planta.
//
// Responsabilidades:
//   - Dibujar rectángulos con etiqueta (nombre de enfermedad + confianza)
//   - Mantener las detecciones visibles por unos segundos antes de desvanecer
//   - Limpiar el canvas al finalizar el vuelo
// ─────────────────────────────────────────────────────────────────────────────

const DetectionOverlay = (() => {

  // Referencia al canvas y su contexto 2D
  let _canvas  = null;
  let _ctx     = null;

  // Lista de detecciones activas que se están dibujando
  // Cada una tiene un timestamp para saber cuándo desvanecerlas
  let _deteccionesActivas = [];

  // Cuántos milisegundos se mantiene visible cada rectángulo
  const DURACION_MS = 4000; // 4 segundos

  // Loop de animación — dibuja todas las detecciones activas
  let _animFrameId = null;

  // Colores por tipo de enfermedad
  // Cada enfermedad tiene su propio color para diferenciarlos visualmente
  const COLORES = {
    botrytis:          '#e05080', // Rosa — Botrytis (moho gris)
    oidio:             '#e0a020', // Ámbar — Oidio
    antracnosis:       '#8050e0', // Morado — Antracnosis
    mancha_angular:    '#20a0e0', // Azul — Mancha angular
    tizon_tardio:      '#e04020', // Rojo — Tizón tardío
    fusarium:          '#e06020', // Naranja — Fusarium
    mosca_blanca:      '#20e080', // Verde claro — Mosca blanca
    mancha_bacteriana: '#a0e020', // Lima — Mancha bacteriana
    default:           '#d4a020', // Ámbar — cualquier otra
  };

  // ── Inicializar ─────────────────────────────────────────────────────────────

  function _init() {
    _canvas = document.getElementById('detection-canvas');
    if (!_canvas) return;
    _ctx = _canvas.getContext('2d');
  }
  const img = document.getElementById('video-feed');

  // ── Dibujar una detección ───────────────────────────────────────────────────
  // app.js llama a esto cada vez que llega una detección nueva del WebSocket.
  //
  // deteccion: objeto con { enfermedad, confianza, coord_x, coord_y }
  // coord_x y coord_y son proporcionales (0.0 a 1.0) al tamaño del frame

  function dibujar(deteccion) {
    if (!_canvas) _init();
    if (!_canvas || !_ctx) return;

    // Agregar a la lista de detecciones activas con timestamp
    _deteccionesActivas.push({
      ...deteccion,
      inicio: Date.now(),
    });

    // Iniciar el loop de animación si no está corriendo
    if (!_animFrameId) {
      _iniciarLoop();
    }
  }

  // ── Loop de animación ───────────────────────────────────────────────────────
  // requestAnimationFrame es la forma correcta de animar en el navegador.
  // Se ejecuta ~60 veces por segundo sincronizado con el refresco de pantalla.
  // Es más eficiente que setInterval porque el navegador lo pausa
  // cuando la pestaña no está visible.

  function _iniciarLoop() {
    function _tick() {
      const ahora = Date.now();

      // Filtrar detecciones expiradas
      _deteccionesActivas = _deteccionesActivas.filter(
        d => ahora - d.inicio < DURACION_MS
      );

      // Limpiar el canvas completo en cada frame
      if (_canvas) {
        _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
      }

      // Dibujar cada detección activa
      _deteccionesActivas.forEach(d => {
        const tiempoTranscurrido = ahora - d.inicio;
        // Calcular opacidad: empieza en 1.0 y baja a 0.0 en los últimos 500ms
        const opacidad = tiempoTranscurrido > DURACION_MS - 500
          ? (DURACION_MS - tiempoTranscurrido) / 500
          : 1.0;

        _dibujarRectangulo(d, opacidad);
      });

      // Continuar el loop solo si hay detecciones activas
      if (_deteccionesActivas.length > 0) {
        _animFrameId = requestAnimationFrame(_tick);
      } else {
        _animFrameId = null;
        // Limpiar canvas cuando no hay nada que mostrar
        if (_canvas) _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
      }
    }

    _animFrameId = requestAnimationFrame(_tick);
  }

  // ── Dibujar un rectángulo individual ───────────────────────────────────────

  function _dibujarRectangulo(deteccion, opacidad) {
    if (!_canvas || !_ctx) return;

    const w = _canvas.width;
    const h = _canvas.height;

    // Convertir coordenadas proporcionales a píxeles reales del canvas
    // coord_x y coord_y son el centro del objeto detectado (0.0 a 1.0)
    // Asumimos un tamaño de bounding box del 15% del frame como estimado
    const boxW = w * 0.15;
    const boxH = h * 0.15;
    const x    = (deteccion.coord_x * w) - boxW / 2;
    const y    = (deteccion.coord_y * h) - boxH / 2;

    // Obtener color según la enfermedad
    const color = COLORES[deteccion.enfermedad] || COLORES.default;

    // Guardar estado del contexto antes de modificarlo
    _ctx.save();
    _ctx.globalAlpha = opacidad;

    // ── Dibujar el rectángulo ───────────────────────────────────────────────

    // Sombra para que el rectángulo se vea sobre cualquier fondo
    _ctx.shadowColor   = 'rgba(0,0,0,0.8)';
    _ctx.shadowBlur    = 6;

    // Borde del rectángulo
    _ctx.strokeStyle   = color;
    _ctx.lineWidth     = 2;
    _ctx.strokeRect(x, y, boxW, boxH);

    // Fondo semitransparente dentro del rectángulo
    _ctx.fillStyle     = color + '20'; // '20' en hex = 12% de opacidad
    _ctx.fillRect(x, y, boxW, boxH);

    // ── Dibujar la etiqueta ─────────────────────────────────────────────────
    // Muestra el nombre de la enfermedad y el porcentaje de confianza

    const etiqueta    = `${deteccion.enfermedad.replace('_', ' ')} ${Math.round(deteccion.confianza * 100)}%`;
    const paddingEtiq = 4;
    const alturaEtiq  = 18;

    _ctx.font          = 'bold 11px DM Sans, sans-serif';
    const anchoTexto   = _ctx.measureText(etiqueta).width;

    // Fondo de la etiqueta
    _ctx.shadowBlur    = 0;
    _ctx.fillStyle     = color;
    _ctx.fillRect(
      x,
      y - alturaEtiq,
      anchoTexto + paddingEtiq * 2,
      alturaEtiq
    );

    // Texto de la etiqueta
    _ctx.fillStyle     = '#0d1208'; // Verde muy oscuro — contrasta con todos los colores
    _ctx.fillText(etiqueta, x + paddingEtiq, y - paddingEtiq);

    // Restaurar estado del contexto
    _ctx.restore();
  }

  // ── Limpiar overlay ─────────────────────────────────────────────────────────
  // app.js llama a esto al iniciar un vuelo nuevo o al finalizar

  function limpiar() {
    _deteccionesActivas = [];

    // Cancelar el loop de animación si está corriendo
    if (_animFrameId) {
      cancelAnimationFrame(_animFrameId);
      _animFrameId = null;
    }

    // Limpiar el canvas
    if (_canvas && _ctx) {
      _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
    }
  }

  // ── Redimensionar canvas ────────────────────────────────────────────────────
  // Si el usuario redimensiona la ventana, el canvas debe ajustarse
  // para que los rectángulos sigan en el lugar correcto

  function redimensionar() {
    if (!_canvas) return;
    const img = document.getElementById('video-feed');
    if (img && img.clientWidth > 0) {
      _canvas.width  = img.clientWidth;
      _canvas.height = img.clientHeight;
    }
  }

  return {
    dibujar,
    limpiar,
    redimensionar,
  };

})();

// Ajustar canvas cuando cambia el tamaño de la ventana
window.addEventListener('resize', () => DetectionOverlay.redimensionar());

// Inicializar al cargar el DOM
document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('detection-canvas');
  if (canvas) {
    // El canvas por defecto tiene 300x150px — lo ponemos en 0 para que
    // no interfiera visualmente antes de que llegue el primer frame
    canvas.width  = 0;
    canvas.height = 0;
  }
});