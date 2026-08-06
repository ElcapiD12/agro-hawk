// backend/services/agronomyService.js

// ── Perfil por enfermedad: tipo de patógeno y tratamiento específico ─────────
const PERFIL_ENFERMEDAD = {
  botrytis:       { tipo: 'hongo_foliar', nombre: 'Botrytis (moho gris)',
                     quimico: 'Cyprodinil + Fludioxonil (Grupo FRAC 9+12)',
                     bio: 'Inoculación foliar de Trichoderma harzianum (2g/L) al atardecer.',
                     preventivo: 'Biopesticida a base de Azadiractina (Neem) cada 14 días.' },
  oidio:          { tipo: 'hongo_foliar', nombre: 'Oidio (cenicilla)',
                     quimico: 'Azufre micronizado o Miclobutanil.',
                     bio: 'Aplicación foliar de bicarbonato de potasio.',
                     preventivo: 'Ventilación adecuada y evitar riego foliar en horas de calor.' },
  antracnosis:    { tipo: 'hongo_foliar', nombre: 'Antracnosis',
                     quimico: 'Oxicloruro de Cobre.',
                     bio: 'Jabón potásico como coadyuvante limpiador de micelio.',
                     preventivo: 'Evitar salpicadura de agua de suelo a follaje (acolchado/mulch).' },
  tizon_tardio:   { tipo: 'hongo_foliar', nombre: 'Tizón tardío',
                     quimico: 'Clorotalonil o Mancozeb.',
                     bio: 'Extracto de cola de caballo (rico en sílice) como fortalecedor foliar.',
                     preventivo: 'Monitoreo de humedad foliar prolongada, principal detonante.' },
  fusarium:       { tipo: 'suelo_vascular', nombre: 'Fusarium (marchitez vascular)',
                     quimico: 'Sin cura química efectiva una vez establecido en el sistema vascular.',
                     bio: 'Solarización de suelo y aplicación de Trichoderma como preventivo de próximo ciclo.',
                     preventivo: 'Priorizar variedades resistentes y evitar encharcamiento — el hongo entra por raíz.' },
  mosca_blanca:   { tipo: 'insecto',       nombre: 'Mosca blanca',
                     quimico: 'Imidacloprid (sistémico) en aplicación dirigida al envés de la hoja.',
                     bio: 'Trampas cromáticas amarillas + liberación de Encarsia formosa (avispa parasitoide).',
                     preventivo: 'Mallas anti-áfidos en accesos del invernadero.' },
};

/**
 * Calcula la prescripción basada en MIP (Manejo Integrado de Plagas),
 * variaciones de área afectada y microclima del ESP32.
 */
function evaluarEvolucionYRiesgo(reporteActual, reporteAnterior, lecturasSensores = []) {
  const crop = (reporteActual.crop_type || 'fresa').toLowerCase();
  const afectacionActual = Number(reporteActual.porcentaje_afectado) || 0;
  const afectacionPrevia = reporteAnterior ? (Number(reporteAnterior.porcentaje_afectado) || 0) : null;

  let humAire = 0, humSuelo = 0, temp = 0;
  if (lecturasSensores.length > 0) {
    const sum = lecturasSensores.reduce((acc, s) => ({
      ha: acc.ha + (Number(s.humedad_aire) || 0),
      hs: acc.hs + (Number(s.humedad_suelo) || 0),
      t: acc.t + (Number(s.temperatura) || 0)
    }), { ha: 0, hs: 0, t: 0 });

    humAire = sum.ha / lecturasSensores.length;
    humSuelo = sum.hs / lecturasSensores.length;
    temp = sum.t / lecturasSensores.length;
  }

  let tendencia = 'NUEVO';
  let deltaAfectacion = 0;

  if (afectacionPrevia !== null) {
    deltaAfectacion = afectacionActual - afectacionPrevia;
    if (deltaAfectacion < -1.0) tendencia = 'MEJORANDO';
    else if (deltaAfectacion > 1.0) tendencia = 'EMPEORANDO';
    else tendencia = 'ESTABILIZADO';
  }

  const enfermedadKey = (reporteActual.enfermedad_principal || '').toLowerCase().trim();
  const prescripcion = _generarPrescripcionMIP(enfermedadKey, afectacionActual, tendencia, humAire, humSuelo, temp);

  return {
    tendencia,
    delta_porcentaje: deltaAfectacion.toFixed(1),
    promedios_sensores: {
      humedad_aire: humAire.toFixed(1),
      humedad_suelo: humSuelo.toFixed(1),
      temperatura: temp.toFixed(1)
    },
    prescripcion
  };
}

function _generarPrescripcionMIP(enfermedadKey, afectacion, tendencia, humAire, humSuelo, temp) {
  // Caso 1: Cultivo sano — sin detección, sin importar qué enfermedad se buscaba
  if (afectacion === 0 || !enfermedadKey) {
    return {
      fase: "NIVEL 0 — PREVENTIVO / MANTENIMIENTO",
      diagnostico: "Sin presencia de patógenos detectados.",
      accion_quimica: "Sin aplicación fitosanitaria requerida.",
      accion_bio: "Aplicar biopesticida a base de Azadiractina (Neem) cada 14 días.",
      alerta_sensor: humAire > 80 ? "⚠️ Alta humedad relativa en aire. Riesgo de esporulación alto. Ventilar." : "Parámetros microclimáticos estables."
    };
  }

  const perfil = PERFIL_ENFERMEDAD[enfermedadKey];

  if (!perfil) {
    return {
      fase: "NIVEL 1 — REQUIERE REVISIÓN MANUAL",
      diagnostico: `Detección de "${enfermedadKey}" (${afectacion}% afectado) sin perfil de tratamiento registrado en el sistema.`,
      accion_quimica: "Consultar con agrónomo certificado antes de aplicar tratamiento.",
      accion_bio: "N/A — pendiente de diagnóstico manual.",
      alerta_sensor: "Verificar condiciones ambientales manualmente."
    };
  }

  // Caso: primera detección en esta zona (sin historial que comparar)
  if (tendencia === 'NUEVO' || tendencia === 'EMPEORANDO' || tendencia === 'ESTABILIZADO') {
    let alertaSensor;
    if (perfil.tipo === 'suelo_vascular') {
      alertaSensor = humSuelo > 75
        ? "🚨 Suelo saturado — condición ideal para Fusarium. Mejorar drenaje urgentemente."
        : "Vigilar drenaje del suelo, factor clave para esta enfermedad.";
    } else if (perfil.tipo === 'insecto') {
      alertaSensor = temp > 28
        ? "⚠️ Temperatura alta favorece reproducción acelerada de la plaga."
        : "Revisar densidad poblacional en trampas.";
    } else {
      alertaSensor = humSuelo > 75
        ? "🚨 Suelo saturado de humedad. Suspender riego por goteo por 48h."
        : "Mantener monitoreo de humedad.";
    }

    return {
      fase: tendencia === 'NUEVO' ? "NIVEL 1 — PRIMERA DETECCIÓN" : "NIVEL 2 — TRATAMIENTO DE CURA Y ROTACIÓN (MIP)",
      diagnostico: tendencia === 'NUEVO'
        ? `Primer registro de ${perfil.nombre} en esta zona (${afectacion}% afectado).`
        : `Brote activo de ${perfil.nombre} con tendencia desfavorable (${afectacion}% afectado).`,
      accion_quimica: perfil.quimico,
      accion_bio: perfil.bio,
      alerta_sensor: alertaSensor
    };

  // Caso: mejorando (solo posible si sí había reporte anterior)
  return {
    fase: "NIVEL 1 — EVOLUCIÓN FAVORABLE",
    diagnostico: `Respuesta positiva al tratamiento previo de ${perfil.nombre}. Reducción de área infectada a ${afectacion}%.`,
    accion_quimica: `Mantener dosis preventiva reducida: ${perfil.preventivo}`,
    accion_bio: perfil.bio,
    alerta_sensor: "Condiciones de humedad y temperatura controladas."
  };
  }

  // Caso 3: Mejorando
  return {
    fase: "NIVEL 1 — EVOLUCIÓN FAVORABLE",
    diagnostico: `Respuesta positiva al tratamiento previo de ${perfil.nombre}. Reducción de área infectada a ${afectacion}%.`,
    accion_quimica: `Mantener dosis preventiva reducida: ${perfil.preventivo}`,
    accion_bio: perfil.bio,
    alerta_sensor: "Condiciones de humedad y temperatura controladas."
  };
}

module.exports = { evaluarEvolucionYRiesgo };