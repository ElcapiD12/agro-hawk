// ─── Agro Hawk · Servicio de IA ──────────────────────────────────────────────
// Envía frames al modelo YOLOv8 (Python/Flask) y procesa las detecciones.
// El modelo corre en un proceso separado en localhost:5000.

const { AI } = require('../config/constants');
const { guardarDeteccion } = require('./supabaseService');

// ── Analizar un frame ─────────────────────────────────────────────────────────

async function analizarFrame({ frame, vuelo_id, crop_type }) {
  try {
    const respuesta = await fetch(AI.INFERENCE_URL, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ image: frame, crop_type }),
    });

    if (!respuesta.ok) {
      console.warn(`[AI] El modelo respondió con status ${respuesta.status}`);
      return null;
    }

    const resultado = await respuesta.json();

    // El modelo devuelve un array de detecciones, cada una con:
    // { label, confidence, x, y, width, height }
    if (!resultado.detecciones || resultado.detecciones.length === 0) {
      return null;
    }

    // Filtrar solo detecciones con confianza suficiente
    const deteccionesValidas = resultado.detecciones.filter(
      (d) => d.confidence >= AI.CONFIDENCE_THRESHOLD
    );

    if (deteccionesValidas.length === 0) return null;

    // Guardar cada detección válida en Supabase
    const guardadas = await Promise.all(
      deteccionesValidas.map((d) =>
        guardarDeteccion({
          vuelo_id,
          enfermedad:  d.label,
          confianza:   d.confidence,
          crop_type,
          coord_x:     d.x,
          coord_y:     d.y,
          imagen_url:  resultado.imagen_url || null,
        })
      )
    );

    console.log(`[AI] ${guardadas.length} detección(es) guardada(s) en vuelo ${vuelo_id}`);
    return guardadas;

  } catch (err) {
    // El modelo de IA puede no estar corriendo en desarrollo
    // No rompemos el sistema — solo logueamos el error
    console.warn('[AI] Servicio de inferencia no disponible:', err.message);
    return null;
  }
}

// ── Generar recomendación automática ─────────────────────────────────────────
// Al finalizar un vuelo, esta función analiza todas las detecciones
// y genera una recomendación para el agricultor.

function generarRecomendacion(detecciones, crop_type) {
  if (!detecciones || detecciones.length === 0) {
    return 'No se detectaron enfermedades. El cultivo luce saludable.';
  }

  // Contar frecuencia de cada enfermedad
  const frecuencia = detecciones.reduce((acc, d) => {
    acc[d.enfermedad] = (acc[d.enfermedad] || 0) + 1;
    return acc;
  }, {});

  // Encontrar la enfermedad más frecuente
  const enfermedadPrincipal = Object.entries(frecuencia)
    .sort((a, b) => b[1] - a[1])[0][0];

  // Recomendaciones por enfermedad
  const recomendaciones = {
    botrytis:          'Se detectó Botrytis (moho gris). Reducir humedad, mejorar ventilación y aplicar fungicida a base de iprodiona.',
    oidio:             'Se detectó Oidio. Aplicar fungicida a base de azufre. Evitar riegos por aspersión.',
    antracnosis:       'Se detectó Antracnosis. Retirar frutos afectados y aplicar cobre en las zonas detectadas.',
    mancha_angular:    'Se detectó Mancha Angular. Aplicar bactericida con cobre. Evitar mojar el follaje.',
    tizon_tardio:      'Se detectó Tizón Tardío. Aplicar fungicida sistémico inmediatamente. Alta prioridad.',
    fusarium:          'Se detectó Fusarium. Retirar plantas afectadas para evitar contagio. Tratar suelo.',
    mosca_blanca:      'Se detectó Mosca Blanca. Aplicar insecticida sistémico. Revisar plantas aledañas.',
    mancha_bacteriana: 'Se detectó Mancha Bacteriana. Aplicar bactericida cúprico. Evitar trabajo en campo húmedo.',
  };

  return recomendaciones[enfermedadPrincipal]
    || `Se detectó ${enfermedadPrincipal}. Consultar con un agrónomo para tratamiento específico.`;
}

module.exports = { analizarFrame, generarRecomendacion };
