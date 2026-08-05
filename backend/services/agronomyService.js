// backend/services/agronomyService.js

/**
 * Calcula la prescripción basada en MIP (Manejo Integrado de Plagas),
 * variaciones de área afectada y microclima del ESP32.
 */
function evaluarEvolucionYRiesgo(reporteActual, reporteAnterior, lecturasSensores = []) {
  const crop = (reporteActual.crop_type || 'fresa').toLowerCase();
  const afectacionActual = Number(reporteActual.porcentaje_afectado) || 0;
  const afectacionPrevia = reporteAnterior ? (Number(reporteAnterior.porcentaje_afectado) || 0) : null;
  
  // Promediar variables ambientales del ESP32 durante el vuelo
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

  const prescripcion = _generarPrescripcionMIP(crop, reporteActual.enfermedad_principal, afectacionActual, tendencia, humAire, humSuelo, temp);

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

function _generarPrescripcionMIP(crop, enfermedad, afectacion, tendencia, humAire, humSuelo, temp) {
  // Caso 1: Cultivo Sano
  if (afectacion === 0) {
    return {
      fase: "NIVEL 0 — PREVENTIVO / MANTENIMIENTO",
      diagnostico: "Sin presencia de patógenos detectados.",
      accion_quimica: "Sin aplicación fitosanitaria requerida.",
      accion_bio: "Aplicar biopesticida a base de Azadiractina (Neem) cada 14 días.",
      alerta_sensor: humAire > 80 ? "⚠️ Alta humedad relativa en aire. Riesgo de esporulación alto. Ventilar." : "Parámetros microclimáticos estables."
    };
  }

  // Caso 2: Empeorando o Estancado (Fase de Resistencia / Choque)
  if (tendencia === 'EMPEORANDO' || tendencia === 'ESTABILIZADO') {
    return {
      fase: "NIVEL 2 — TRATAMIENTO DE CURA Y ROTACIÓN (MIP)",
      diagnostico: `Brote activo de ${enfermedad || 'patógeno'} con tendencia desfavorable (${afectacion}% afectado).`,
      accion_quimica: "Rotación de ingrediente activo: Aplicar Cyprodinil + Fludioxonil (Grupo FRAC 9+12) para romper resistencia.",
      accion_bio: "Inoculación foliar de Trichoderma harzianum (2g/L) al atardecer.",
      alerta_sensor: humSuelo > 75 ? "🚨 Suelo saturado de humedad. Suspender riego por goteo por 48h." : "Mantener monitoreo de humedad."
    };
  }

  // Caso 3: Mejorando
  return {
    fase: "NIVEL 1 — EVOLUCIÓN FAVORABLE",
    diagnostico: `Respuesta positiva al tratamiento previo. Reducción de área infectada a ${afectacion}%.`,
    accion_quimica: "Mantener dosis preventiva de Oxicloruro de Cobre.",
    accion_bio: "Aplicar jabón potásico como coadyuvante limpiador de micelio.",
    alerta_sensor: "Condiciones de humedad y temperatura controladas."
  };
}

module.exports = { evaluarEvolucionYRiesgo };